# Autotouch AI — Inbound Webhook & Lead Sync Starter

A lightweight, zero-runtime-dependency TypeScript starter template that receives inbound form and CRM webhooks, validates and normalizes payloads, verifies optional HMAC-SHA256 signatures, and syncs B2B leads and companies to the **[Autotouch AI](https://www.autotouch.ai)** REST API.

Built to deploy in one click on **Vercel**, **Render**, **Railway**, **Netlify**, or **Fly.io** — with an interactive status UI at `/` so you can inspect configuration and test webhooks immediately after deployment.

**Live Demo:** [https://autotouch-webhook-starter.vercel.app](https://autotouch-webhook-starter.vercel.app)

## One-Click Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FAutotouch-AI%2Fautotouch-webhook-starter&project-name=autotouch-webhook-starter&repository-name=autotouch-webhook-starter&demo-title=Autotouch%20AI%20Webhook%20%26%20Lead%20Sync%20Starter&demo-description=Zero-dependency%20TypeScript%20inbound%20webhook%20receiver%20and%20B2B%20lead%2Fcompany%20sync%20starter%20for%20Autotouch%20AI.&demo-url=https%3A%2F%2Fautotouch-webhook-starter.vercel.app)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Autotouch-AI/autotouch-webhook-starter)
[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/new/template?template=https%3A%2F%2Fgithub.com%2FAutotouch-AI%2Fautotouch-webhook-starter)

> **Zero-config preview mode:** If `AUTOTOUCH_API_KEY` is left blank on first deploy, the app boots in **Dry-Run Preview** mode so you can verify your webhook payloads and status UI right away, then add your API key when ready for live sync.

## Features

- **Zero runtime dependencies** — uses native Node.js 20+ Web Fetch API, `node:http`, and `node:crypto`.
- **Flexible payload normalization** — accepts flat JSON form payloads as well as nested CRM/analytics payloads (`data`, `lead`, `contact`, `properties`, `traits`, `fields`), splits `full_name` into `first_name`/`last_name`, normalizes domains, and infers company domains from work emails.
- **Idempotent lead & company sync** — looks up existing companies (`POST /companies/query`) and leads (`POST /leads/query`) before creating (`POST /companies/`, `POST /leads/`) or updating (`PUT /leads/{lead_id}`) via the [Autotouch AI REST API](https://www.autotouch.ai/docs/api/quickstart).
- **Optional HMAC-SHA256 verification** — set `WEBHOOK_SIGNING_SECRET` to enforce timing-safe signature validation on `X-Autotouch-Signature` or `X-Webhook-Signature`.
- **Built-in status dashboard** — live configuration overview, interactive test webhook sender, and recent delivery log at `GET /`.
- **Multi-cloud ready** — includes verified manifests for Vercel (`vercel.json`), Render (`render.yaml`), Railway (`railway.json`), Netlify (`netlify.toml`), and Fly.io (`fly.toml` + `Dockerfile`).

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Status dashboard UI with interactive webhook tester and recent delivery log |
| `GET` | `/api/health` | JSON health check (`?verify_auth=true` calls `GET /auth/check` against Autotouch AI) |
| `GET` | `/api/events` | Recent in-memory webhook deliveries (up to 25 entries) |
| `POST` | `/api/webhook/inbound` | Receive, validate, and sync an inbound lead/company webhook |

## Environment Variables

Copy `.env.example` to `.env` for local development:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `AUTOTOUCH_API_KEY` | For live sync | _(empty -> dry-run)_ | Scoped Developer API Key from Autotouch (`Settings -> Developer API Keys`) with `leads:read`, `leads:write`, `companies:read`, `companies:write` |
| `AUTOTOUCH_API_BASE_URL` | No | `https://app.autotouch.ai/api` | Autotouch AI REST API base URL |
| `WEBHOOK_SIGNING_SECRET` | No | _(empty)_ | HMAC-SHA256 secret for verifying `X-Autotouch-Signature` / `X-Webhook-Signature` (also accepts `AUTOTOUCH_WEBHOOK_SECRET`) |
| `SYNC_COMPANIES` | No | `true` | Automatically lookup/create the company record when a company domain is present |
| `DRY_RUN` | No | `false` | Force dry-run mode even when `AUTOTOUCH_API_KEY` is configured |
| `PORT` | No | `3000` | Listening port for standalone Node server (Render, Railway, Fly.io, Docker, local) |

## Quickstart (Local)

```bash
git clone https://github.com/Autotouch-AI/autotouch-webhook-starter.git
cd autotouch-webhook-starter
npm ci
npm run build
npm test
npm start
```

Open `http://localhost:3000` or send a test webhook:

```bash
curl -X POST http://localhost:3000/api/webhook/inbound \
  -H "Content-Type: application/json" \
  -d '{
    "email": "alex@acme.com",
    "full_name": "Alex Rivera",
    "title": "VP of Sales",
    "company_name": "Acme Corp",
    "company_domain": "acme.com",
    "phone_number": "+14155550199",
    "source": "website_demo_form",
    "notes": "Requested outbound demo"
  }'
```

### Signed Webhook Request (Optional)

When `WEBHOOK_SIGNING_SECRET` is configured, sign the raw JSON request body with HMAC-SHA256 and pass it in `X-Autotouch-Signature` (or `X-Webhook-Signature`):

```bash
BODY='{"email":"alex@acme.com","full_name":"Alex Rivera","company_name":"Acme Corp"}'
SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$WEBHOOK_SIGNING_SECRET" -hex | awk '{print $2}')"

curl -X POST http://localhost:3000/api/webhook/inbound \
  -H "Content-Type: application/json" \
  -H "X-Autotouch-Signature: $SIG" \
  -d "$BODY"
```

## Cloud Deployment Guides

### Vercel

Click **Deploy with Vercel** above or run:

```bash
npx vercel
```

Vercel automatically detects `src/app.ts` as the Node.js TypeScript entrypoint and serves static files from `public/` (no required environment variables to boot in dry-run preview mode; add `AUTOTOUCH_API_KEY` in Project Settings when ready for live sync).

### Render (Blueprint)

Click **Deploy to Render** above. Render automatically reads `render.yaml`, provisions the Node web service, generates a `WEBHOOK_SIGNING_SECRET`, and monitors `/api/health`.

### Railway

Click **Deploy on Railway** above or connect this repo in your Railway workspace. `railway.json` configures Nixpacks build, start command, and `/api/health` checks.

### Netlify

Connect this repository in Netlify or run:

```bash
npx netlify deploy --prod
```

`netlify.toml` bundles `netlify/functions/server.ts` with esbuild and routes all traffic to the Web Standard Fetch function.

### Fly.io (Docker)

```bash
fly launch --copy-config
fly secrets set AUTOTOUCH_API_KEY="your_api_key" WEBHOOK_SIGNING_SECRET="your_secret"
fly deploy
```

`fly.toml` and the multi-stage `Dockerfile` build a minimal non-root Node 22 Alpine container with `/api/health` checks.

## Resources

- [Autotouch AI](https://www.autotouch.ai) — AI-first sales engagement platform for growing sales teams
- [Autotouch REST API Quickstart](https://www.autotouch.ai/docs/api/quickstart)
- [Autotouch OpenAPI 3.0.3 Specification](https://github.com/Autotouch-AI/autotouch-openapi)
- [Autotouch TypeScript SDK (`@autotouch-ai/sdk`)](https://github.com/Autotouch-AI/autotouch-js)

## License

[MIT](./LICENSE) © Autotouch AI
