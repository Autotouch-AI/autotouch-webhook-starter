import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createNodeHandler } from "../src/node-adapter.js";
import type { AppConfig } from "../src/types.js";
import { computeHmacSignature } from "../src/webhook.js";

function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    apiKey: null,
    apiBaseUrl: "https://app.autotouch.ai/api",
    webhookSigningSecret: null,
    syncCompanies: true,
    dryRun: true,
    port: 0,
    ...overrides,
  };
}

test("GET / renders status dashboard linking to Autotouch AI", async () => {
  const handle = createApp({ config: makeConfig() });
  const res = await handle(new Request("http://localhost:3000/"));
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /text\/html/);
  const html = await res.text();
  assert.match(html, /https:\/\/www\.autotouch\.ai/);
  assert.match(html, /POST \/api\/webhook\/inbound/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:description"/);
  assert.match(html, /name="twitter:card"/);
});

test("GET /api/health returns service metadata", async () => {
  const handle = createApp({ config: makeConfig() });
  const res = await handle(new Request("http://localhost:3000/api/health"));
  assert.equal(res.status, 200);
  const body = (await res.json()) as Record<string, unknown>;
  assert.equal(body.ok, true);
  assert.equal(body.service, "autotouch-webhook-starter");
  assert.equal(body.mode, "dry_run");
  assert.equal(body.homepageUrl, "https://www.autotouch.ai");
});

test("POST /api/webhook/inbound validates payload in dry-run mode and logs delivery", async () => {
  const handle = createApp({ config: makeConfig() });
  const res = await handle(
    new Request("http://localhost:3000/api/webhook/inbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "alex@acme.com",
        full_name: "Alex Rivera",
        company_name: "Acme Corp",
        source: "hubspot_form",
      }),
    }),
  );

  assert.equal(res.status, 200);
  const data = (await res.json()) as Record<string, unknown>;
  assert.equal(data.ok, true);
  assert.equal(data.mode, "dry_run");
  assert.equal(data.leadAction, "dry_run");

  const eventsRes = await handle(new Request("http://localhost:3000/api/events"));
  const eventsData = (await eventsRes.json()) as { count: number; events: Array<{ email: string }> };
  assert.equal(eventsData.count, 1);
  assert.equal(eventsData.events[0]?.email, "alex@acme.com");
});

test("POST /api/webhook/inbound creates company and lead in live mode via Autotouch REST API", async () => {
  const calls: Array<{ url: string; method: string; auth: string | null }> = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    calls.push({ url, method, auth: headers.get("authorization") });

    if (url.endsWith("/companies/query") && method === "POST") {
      return new Response(JSON.stringify({ companies: [], has_more: false }), { status: 200 });
    }
    if (url.endsWith("/companies/") && method === "POST") {
      return new Response(JSON.stringify({ id: "comp_01", name: "Acme Corp", domain: "acme.com" }), {
        status: 201,
      });
    }
    if (url.endsWith("/leads/query") && method === "POST") {
      return new Response(JSON.stringify({ leads: [], has_more: false }), { status: 200 });
    }
    if (url.endsWith("/leads/") && method === "POST") {
      return new Response(
        JSON.stringify({ id: "lead_01", email: "alex@acme.com", company_domain: "acme.com" }),
        { status: 201 },
      );
    }
    return new Response(JSON.stringify({ detail: "Unexpected endpoint" }), { status: 404 });
  };

  const secret = "test-hmac-secret";
  const handle = createApp({
    config: makeConfig({
      apiKey: "at_live_test_key",
      dryRun: false,
      webhookSigningSecret: secret,
    }),
    fetchImpl: mockFetch,
  });

  const payload = JSON.stringify({
    email: "alex@acme.com",
    first_name: "Alex",
    last_name: "Rivera",
    company_name: "Acme Corp",
    company_domain: "acme.com",
  });

  // Unsigned request should be rejected with 401
  const rejected = await handle(
    new Request("http://localhost:3000/api/webhook/inbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    }),
  );
  assert.equal(rejected.status, 401);

  // Signed request should succeed and create both company and lead
  const sig = computeHmacSignature(payload, secret);
  const res = await handle(
    new Request("http://localhost:3000/api/webhook/inbound", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Autotouch-Signature": sig,
      },
      body: payload,
    }),
  );

  assert.equal(res.status, 201);
  const body = (await res.json()) as {
    ok: boolean;
    mode: string;
    leadAction: string;
    companyAction: string;
    lead: { id: string };
    company: { id: string };
  };
  assert.equal(body.ok, true);
  assert.equal(body.mode, "live");
  assert.equal(body.leadAction, "created");
  assert.equal(body.companyAction, "created");
  assert.equal(body.lead.id, "lead_01");
  assert.equal(body.company.id, "comp_01");
  assert.equal(calls.length, 4);
  assert.equal(calls[0]?.auth, "Bearer at_live_test_key");
});

test("Node HTTP server adapter handles live requests end-to-end", async () => {
  const handle = createApp({ config: makeConfig() });
  const server = createServer(createNodeHandler(handle));

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean };
    assert.equal(health.ok, true);

    const badMethod = await fetch(`http://127.0.0.1:${port}/api/webhook/inbound`);
    assert.equal(badMethod.status, 405);

    const notFound = await fetch(`http://127.0.0.1:${port}/nonexistent`);
    assert.equal(notFound.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

test("loadConfig boots cleanly in dry-run mode when env vars are unset and accepts AUTOTOUCH_WEBHOOK_SECRET alias", () => {
  const emptyCfg = loadConfig({});
  assert.equal(emptyCfg.dryRun, true);
  assert.equal(emptyCfg.apiKey, null);
  assert.equal(emptyCfg.webhookSigningSecret, null);

  const aliasCfg = loadConfig({ AUTOTOUCH_WEBHOOK_SECRET: "alias-secret" });
  assert.equal(aliasCfg.webhookSigningSecret, "alias-secret");
  assert.equal(aliasCfg.dryRun, true);
});
