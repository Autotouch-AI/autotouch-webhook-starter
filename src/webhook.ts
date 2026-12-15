import { createHmac, timingSafeEqual } from "node:crypto";
import type { NormalizedLeadInput, ValidationResult } from "./types.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pickString(sources: Record<string, unknown>[], keys: string[]): string | undefined {
  for (const src of sources) {
    for (const key of keys) {
      const value = src[key];
      if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed.length > 0) {
          return trimmed;
        }
      }
    }
  }
  return undefined;
}

export function normalizeDomain(input: string | undefined): string | undefined {
  if (!input) {
    return undefined;
  }
  let candidate = input.trim().toLowerCase();
  if (!candidate) {
    return undefined;
  }
  candidate = candidate.replace(/^https?:\/\//, "");
  candidate = candidate.replace(/^www\./, "");
  candidate = candidate.split("/")[0] ?? "";
  candidate = candidate.split("?")[0] ?? "";
  candidate = candidate.split("#")[0] ?? "";
  candidate = candidate.split(":")[0] ?? "";
  if (!candidate.includes(".") || /\s/.test(candidate)) {
    return undefined;
  }
  return candidate;
}

export function inferDomainFromEmail(email: string): string | undefined {
  const parts = email.toLowerCase().split("@");
  if (parts.length !== 2) {
    return undefined;
  }
  const domain = parts[1];
  if (!domain || FREE_EMAIL_DOMAINS.has(domain)) {
    return undefined;
  }
  return domain;
}

export function splitFullName(fullName: string | undefined): {
  firstName?: string;
  lastName?: string;
} {
  if (!fullName) {
    return {};
  }
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return {};
  }
  if (parts.length === 1) {
    return { firstName: parts[0] };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

function extractNestedObjects(payload: Record<string, unknown>): Record<string, unknown>[] {
  const sources: Record<string, unknown>[] = [payload];
  const nestedKeys = ["data", "lead", "contact", "properties", "traits", "fields", "payload"];
  for (const key of nestedKeys) {
    const candidate = payload[key];
    if (isRecord(candidate)) {
      sources.push(candidate);
      if (isRecord(candidate.properties)) {
        sources.push(candidate.properties);
      }
      if (isRecord(candidate.traits)) {
        sources.push(candidate.traits);
      }
    }
  }
  return sources;
}

export function parseInboundWebhookPayload(rawPayload: unknown): ValidationResult {
  if (!isRecord(rawPayload)) {
    return {
      ok: false,
      errors: ["Request body must be a JSON object."],
    };
  }

  const sources = extractNestedObjects(rawPayload);
  const errors: string[] = [];

  const email = pickString(sources, ["email", "work_email", "email_address", "contact_email"])?.toLowerCase();
  if (!email) {
    errors.push("Missing required field: email.");
  } else if (!EMAIL_RE.test(email)) {
    errors.push(`Invalid email address: ${email}`);
  }

  let firstName = pickString(sources, ["first_name", "firstName", "firstname", "given_name"]);
  let lastName = pickString(sources, ["last_name", "lastName", "lastname", "family_name"]);
  const fullName = pickString(sources, ["full_name", "fullName", "name"]);

  if ((!firstName || !lastName) && fullName) {
    const split = splitFullName(fullName);
    firstName = firstName ?? split.firstName;
    lastName = lastName ?? split.lastName;
  }

  const title = pickString(sources, ["title", "job_title", "jobTitle", "role"]);
  const companyName = pickString(sources, ["company_name", "companyName", "company", "organization"]);
  const rawDomain = pickString(sources, [
    "company_domain",
    "companyDomain",
    "domain",
    "website",
    "company_website",
  ]);
  const companyDomain = normalizeDomain(rawDomain) ?? (email ? inferDomainFromEmail(email) : undefined);

  const phoneNumber = pickString(sources, [
    "phone_number",
    "phoneNumber",
    "phone",
    "mobile",
    "primary_phone",
  ]);
  const linkedinUrl = pickString(sources, ["linkedin_url", "linkedinUrl", "linkedin"]);
  if (linkedinUrl && !/^https?:\/\//i.test(linkedinUrl)) {
    errors.push("Field linkedin_url must start with http:// or https://.");
  }

  const city = pickString(sources, ["city"]);
  const state = pickString(sources, ["state", "region"]);
  const country = pickString(sources, ["country"]);
  const notes = pickString(sources, ["notes", "message", "comments"]);
  const source = pickString(sources, ["source", "utm_source", "provider", "form_name"]) ?? "inbound_webhook";

  if (errors.length > 0 || !email) {
    return { ok: false, errors };
  }

  const customFields: Record<string, unknown> = {
    webhook_source: source,
  };
  if (isRecord(rawPayload.custom_fields)) {
    Object.assign(customFields, rawPayload.custom_fields);
  }

  const lead: NormalizedLeadInput = {
    email,
    source,
    custom_fields: customFields,
  };

  if (firstName) lead.first_name = firstName;
  if (lastName) lead.last_name = lastName;
  if (title) lead.title = title;
  if (companyName) lead.company_name = companyName;
  if (companyDomain) lead.company_domain = companyDomain;
  if (phoneNumber) lead.phone_number = phoneNumber;
  if (linkedinUrl) lead.linkedin_url = linkedinUrl;
  if (city) lead.city = city;
  if (state) lead.state = state;
  if (country) lead.country = country;
  if (notes) lead.notes = notes;

  return {
    ok: true,
    lead,
    errors: [],
  };
}

export function computeHmacSignature(rawBody: string, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
}

export function verifyWebhookSignature(
  rawBody: string,
  headerSignature: string | null,
  secret: string | null,
): { valid: boolean; reason?: string } {
  if (!secret) {
    return { valid: true };
  }
  if (!headerSignature || !headerSignature.trim()) {
    return { valid: false, reason: "Missing webhook signature header." };
  }

  const normalized = headerSignature.trim().startsWith("sha256=")
    ? headerSignature.trim()
    : `sha256=${headerSignature.trim()}`;
  const expected = computeHmacSignature(rawBody, secret);

  const providedBuf = Buffer.from(normalized, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return { valid: false, reason: "Invalid webhook signature." };
  }

  if (!timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: "Invalid webhook signature." };
  }
  return { valid: true };
}
