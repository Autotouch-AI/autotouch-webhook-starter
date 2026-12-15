import { createServer } from "node:http";
import { defaultHandleRequest } from "./app.js";
import { loadConfig } from "./config.js";
import { createNodeHandler } from "./node-adapter.js";

const config = loadConfig();
const server = createServer(createNodeHandler(defaultHandleRequest));

server.listen(config.port, "0.0.0.0", () => {
  const mode = config.dryRun ? "dry-run" : "live";
  console.log(
    `[autotouch-webhook-starter] listening on http://0.0.0.0:${config.port} (mode=${mode}, api=${config.apiBaseUrl})`,
  );
});
