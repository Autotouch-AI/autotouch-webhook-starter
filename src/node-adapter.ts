import type { IncomingMessage, ServerResponse } from "node:http";

const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB

function readNodeRequestBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Request payload exceeds 1 MiB limit."));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export function createNodeHandler(handleRequest: (req: Request) => Promise<Response>) {
  return async function nodeHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const method = (req.method ?? "GET").toUpperCase();
      const host = req.headers.host ?? "localhost";
      const forwardedProto = req.headers["x-forwarded-proto"];
      const protocol =
        typeof forwardedProto === "string" && forwardedProto.split(",")[0]?.trim() === "https"
          ? "https"
          : "http";
      const fullUrl = `${protocol}://${host}${req.url ?? "/"}`;

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) {
          for (const item of value) {
            headers.append(key, item);
          }
        } else if (typeof value === "string") {
          headers.set(key, value);
        }
      }

      const hasBody = !["GET", "HEAD"].includes(method);
      const bodyBuffer = hasBody ? await readNodeRequestBody(req) : undefined;

      const webRequest = new Request(fullUrl, {
        method,
        headers,
        body: bodyBuffer && bodyBuffer.length > 0 ? new Uint8Array(bodyBuffer) : undefined,
      });

      const webResponse = await handleRequest(webRequest);
      res.statusCode = webResponse.status;
      webResponse.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      const responseBuffer = Buffer.from(await webResponse.arrayBuffer());
      res.end(responseBuffer);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          ok: false,
          error: err instanceof Error ? err.message : "Internal server error",
        }),
      );
    }
  };
}
