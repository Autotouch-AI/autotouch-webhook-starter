import assert from "node:assert/strict";
import test from "node:test";
import {
  computeHmacSignature,
  inferDomainFromEmail,
  normalizeDomain,
  parseInboundWebhookPayload,
  splitFullName,
  verifyWebhookSignature,
} from "../src/webhook.js";

test("parseInboundWebhookPayload normalizes flat form payload and infers company domain", () => {
  const result = parseInboundWebhookPayload({
    email: "Alex.Rivera@Acme.COM",
    full_name: "Alex Rivera",
    jobTitle: "VP of Sales",
    company: "Acme Corp",
    phone: "+14155550199",
    linkedin: "https://www.linkedin.com/in/alex-rivera",
    source: "webflow_demo_form",
    notes: "Wants outbound sequence demo",
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.equal(result.lead?.email, "alex.rivera@acme.com");
  assert.equal(result.lead?.first_name, "Alex");
  assert.equal(result.lead?.last_name, "Rivera");
  assert.equal(result.lead?.title, "VP of Sales");
  assert.equal(result.lead?.company_name, "Acme Corp");
  assert.equal(result.lead?.company_domain, "acme.com");
  assert.equal(result.lead?.phone_number, "+14155550199");
  assert.equal(result.lead?.linkedin_url, "https://www.linkedin.com/in/alex-rivera");
  assert.equal(result.lead?.source, "webflow_demo_form");
});

test("parseInboundWebhookPayload supports nested CRM/Segment-style payloads", () => {
  const result = parseInboundWebhookPayload({
    provider: "segment",
    data: {
      traits: {
        work_email: "maya@northstar.io",
        firstName: "Maya",
        lastName: "Chen",
        website: "https://www.northstar.io/pricing",
      },
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.lead?.email, "maya@northstar.io");
  assert.equal(result.lead?.first_name, "Maya");
  assert.equal(result.lead?.last_name, "Chen");
  assert.equal(result.lead?.company_domain, "northstar.io");
  assert.equal(result.lead?.source, "segment");
});

test("parseInboundWebhookPayload rejects missing or malformed email and bad linkedin URL", () => {
  const missingEmail = parseInboundWebhookPayload({ first_name: "Alex" });
  assert.equal(missingEmail.ok, false);
  assert.match(missingEmail.errors[0] ?? "", /Missing required field: email/);

  const badEmail = parseInboundWebhookPayload({ email: "not-an-email" });
  assert.equal(badEmail.ok, false);
  assert.match(badEmail.errors[0] ?? "", /Invalid email address/);

  const badLinkedin = parseInboundWebhookPayload({
    email: "alex@acme.com",
    linkedin_url: "linkedin.com/in/alex",
  });
  assert.equal(badLinkedin.ok, false);
  assert.match(badLinkedin.errors[0] ?? "", /linkedin_url/);
});

test("domain normalization and free email filtering work cleanly", () => {
  assert.equal(normalizeDomain("https://www.Example.COM/about?x=1"), "example.com");
  assert.equal(normalizeDomain("invalid-domain"), undefined);
  assert.equal(inferDomainFromEmail("alex@gmail.com"), undefined);
  assert.equal(inferDomainFromEmail("alex@acme.io"), "acme.io");
  assert.deepEqual(splitFullName("Ada Lovelace Byron"), {
    firstName: "Ada",
    lastName: "Lovelace Byron",
  });
});

test("HMAC-SHA256 webhook signature verification accepts valid signatures and rejects tampered payloads", () => {
  const body = JSON.stringify({ email: "alex@acme.com" });
  const secret = "whsec_test_secret_123";
  const sig = computeHmacSignature(body, secret);

  assert.equal(verifyWebhookSignature(body, sig, secret).valid, true);
  assert.equal(verifyWebhookSignature(body, sig.replace("sha256=", ""), secret).valid, true);
  assert.equal(verifyWebhookSignature(body, "sha256=deadbeef", secret).valid, false);
  assert.equal(verifyWebhookSignature(body, null, secret).valid, false);
  assert.equal(verifyWebhookSignature(body, null, null).valid, true);
});
