import { randomUUID } from "node:crypto";
import { AutotouchApiError, AutotouchClient, syncLeadToAutotouch, type FetchLike } from "./autotouch.js";
import { loadConfig } from "./config.js";
import { createNodeHandler } from "./node-adapter.js";
import type { AppConfig, DeliveryEvent } from "./types.js";
import { renderStatusPage } from "./ui.js";
import { parseInboundWebhookPayload, verifyWebhookSignature } from "./webhook.js";

const MAX_RECENT_EVENTS = 25;

export interface AppDependencies {
  config?: AppConfig;
  fetchImpl?: FetchLike;
  events?: DeliveryEvent[];
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function createApp(deps: AppDependencies = {}) {
  const events: DeliveryEvent[] = deps.events ?? [];
  const fetchImpl = deps.fetchImpl ?? fetch;

  function recordEvent(event: DeliveryEvent): void {
    events.unshift(event);
    if (events.length > MAX_RECENT_EVENTS) {
      events.length = MAX_RECENT_EVENTS;
    }
  }

  return async function handleRequest(request: Request): Promise<Response> {
    const config = deps.config ?? loadConfig();
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();

    if (pathname === "/" && method === "GET") {
      return htmlResponse(renderStatusPage(config));
    }

    if (pathname === "/api/health" && method === "GET") {
      const checkLiveAuth = url.searchParams.get("verify_auth") === "true";
      let authCheck: { checked: boolean; ok?: boolean; organizationId?: string; scopes?: string[]; error?: string } = {
        checked: false,
      };

      if (checkLiveAuth && config.apiKey && !config.dryRun) {
        try {
          const client = new AutotouchClient({
            apiKey: config.apiKey,
            apiBaseUrl: config.apiBaseUrl,
            fetchImpl,
          });
          const res = await client.checkAuth();
          authCheck = {
            checked: true,
            ok: res.ok,
            organizationId: res.organization_id,
            scopes: res.granted_scopes,
          };
        } catch (err) {
          authCheck = {
            checked: true,
            ok: false,
            error: err instanceof Error ? err.message : "Auth check failed",
          };
        }
      }

      return jsonResponse({
        ok: true,
        service: "autotouch-webhook-starter",
        version: "0.1.0",
        mode: config.dryRun ? "dry_run" : "live",
        autotouchApiConfigured: Boolean(config.apiKey),
        autotouchApiBaseUrl: config.apiBaseUrl,
        signatureVerificationEnabled: Boolean(config.webhookSigningSecret),
        syncCompanies: config.syncCompanies,
        authCheck,
        docsUrl: "https://www.autotouch.ai/docs/api/quickstart",
        homepageUrl: "https://www.autotouch.ai",
      });
    }

    if (pathname === "/api/events" && method === "GET") {
      return jsonResponse({
        ok: true,
        count: events.length,
        events,
      });
    }

    if (pathname === "/api/webhook/inbound") {
      if (method !== "POST") {
        return jsonResponse(
          {
            ok: false,
            error: "Method not allowed. Send a POST request with JSON lead payload.",
          },
          405,
        );
      }

      const rawBody = await request.text();
      const signatureHeader =
        request.headers.get("x-autotouch-signature") ?? request.headers.get("x-webhook-signature");

      const sigResult = verifyWebhookSignature(rawBody, signatureHeader, config.webhookSigningSecret);
      if (!sigResult.valid) {
        recordEvent({
          id: randomUUID(),
          receivedAt: new Date().toISOString(),
          source: "unknown",
          email: "n/a",
          status: "rejected",
          message: sigResult.reason ?? "Invalid signature",
        });
        return jsonResponse({ ok: false, error: sigResult.reason ?? "Invalid signature" }, 401);
      }

      let parsedBody: unknown;
      try {
        parsedBody = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        return jsonResponse({ ok: false, error: "Invalid JSON request body." }, 400);
      }

      const validation = parseInboundWebhookPayload(parsedBody);
      if (!validation.ok || !validation.lead) {
        recordEvent({
          id: randomUUID(),
          receivedAt: new Date().toISOString(),
          source: "inbound_webhook",
          email: "invalid",
          status: "rejected",
          message: validation.errors.join(" "),
        });
        return jsonResponse(
          {
            ok: false,
            error: "Payload validation failed.",
            errors: validation.errors,
          },
          400,
        );
      }

      try {
        const outcome = await syncLeadToAutotouch(validation.lead, config, fetchImpl);
        const event: DeliveryEvent = {
          id: randomUUID(),
          receivedAt: new Date().toISOString(),
          source: validation.lead.source,
          email: validation.lead.email,
          companyDomain: validation.lead.company_domain,
          status: outcome.mode === "dry_run" ? "dry_run" : "synced",
          leadAction: outcome.leadAction,
          companyAction: outcome.companyAction,
          leadId: outcome.lead.id,
          companyId: outcome.company?.id,
          message:
            outcome.mode === "dry_run"
              ? "Validated in dry-run mode (set AUTOTOUCH_API_KEY for live sync)."
              : `Lead ${outcome.leadAction}${outcome.company ? `, company ${outcome.companyAction}` : ""}.`,
        };
        recordEvent(event);

        return jsonResponse(
          {
            ok: true,
            deliveryId: event.id,
            mode: outcome.mode,
            leadAction: outcome.leadAction,
            companyAction: outcome.companyAction,
            lead: outcome.lead,
            ...(outcome.company ? { company: outcome.company } : {}),
          },
          outcome.leadAction === "created" ? 201 : 200,
        );
      } catch (err) {
        const status = err instanceof AutotouchApiError && err.status >= 400 && err.status < 500 ? 502 : 502;
        const message = err instanceof Error ? err.message : "Failed to sync lead with Autotouch AI.";
        recordEvent({
          id: randomUUID(),
          receivedAt: new Date().toISOString(),
          source: validation.lead.source,
          email: validation.lead.email,
          companyDomain: validation.lead.company_domain,
          status: "error",
          message,
        });
        return jsonResponse(
          {
            ok: false,
            error: message,
            ...(err instanceof AutotouchApiError ? { upstreamStatus: err.status } : {}),
          },
          status,
        );
      }
    }

    return jsonResponse(
      {
        ok: false,
        error: `Route not found: ${method} ${pathname}`,
      },
      404,
    );
  };
}

export const defaultHandleRequest = createApp();
export default createNodeHandler(defaultHandleRequest);
