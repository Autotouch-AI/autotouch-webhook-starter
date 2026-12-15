import type { AppConfig } from "./types.js";

export function renderStatusPage(config: AppConfig): string {
  const modeLabel = config.dryRun ? "Dry-Run Preview" : "Live Sync";
  const modeBadgeClass = config.dryRun ? "badge-warn" : "badge-ok";
  const sigStatus = config.webhookSigningSecret ? "Enabled (HMAC-SHA256)" : "Optional (not set)";
  const companySyncStatus = config.syncCompanies ? "Enabled" : "Disabled";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Autotouch AI — Inbound Webhook &amp; Lead Sync Starter</title>
  <meta name="description" content="Receive inbound form and CRM webhooks, validate payloads, and sync B2B leads and companies to Autotouch AI." />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Autotouch AI" />
  <meta property="og:title" content="Autotouch AI — Inbound Webhook &amp; Lead Sync Starter" />
  <meta property="og:description" content="Zero-dependency TypeScript starter template to receive inbound form and CRM webhooks, validate payloads, and sync B2B leads and companies to Autotouch AI." />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Autotouch AI — Inbound Webhook &amp; Lead Sync Starter" />
  <meta name="twitter:description" content="Receive inbound form and CRM webhooks, validate payloads, and sync B2B leads and companies to Autotouch AI." />
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%236366f1'/%3E%3Cpath d='M9 22L16 8l7 14h-3.4l-3.6-7.6L12.4 22H9z' fill='%23ffffff'/%3E%3C/svg%3E" />
  <style>
    :root {
      --bg: #0b0e14;
      --surface: #121722;
      --border: #232b3b;
      --text: #e6ecf5;
      --muted: #93a1b8;
      --accent: #6366f1;
      --accent-hover: #818cf8;
      --ok: #22c55e;
      --warn: #f59e0b;
      --err: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
    }
    .container {
      max-width: 960px;
      margin: 0 auto;
      padding: 32px 20px 64px;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding-bottom: 24px;
      border-bottom: 1px solid var(--border);
    }
    h1 {
      margin: 0;
      font-size: 1.5rem;
      letter-spacing: -0.02em;
    }
    .subtitle {
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 0.95rem;
    }
    .nav-links {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    a {
      color: var(--accent-hover);
      text-decoration: none;
    }
    a:hover {
      text-decoration: underline;
    }
    .btn-link {
      display: inline-flex;
      align-items: center;
      padding: 8px 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 0.875rem;
      font-weight: 500;
    }
    .btn-link.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #fff;
    }
    .btn-link.primary:hover {
      background: var(--accent-hover);
      text-decoration: none;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin: 24px 0;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px 20px;
    }
    .card h2 {
      margin: 0 0 12px;
      font-size: 1.05rem;
    }
    .metric-label {
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
    }
    .metric-value {
      margin-top: 6px;
      font-size: 1.05rem;
      font-weight: 600;
    }
    .badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .badge-ok { background: rgba(34, 197, 94, 0.16); color: #86efac; }
    .badge-warn { background: rgba(245, 158, 11, 0.16); color: #fcd34d; }
    .badge-err { background: rgba(239, 68, 68, 0.16); color: #fca5a5; }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    textarea {
      width: 100%;
      min-height: 170px;
      background: #090c12;
      color: #dbeafe;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.85rem;
      resize: vertical;
    }
    button {
      margin-top: 12px;
      padding: 10px 16px;
      border-radius: 8px;
      border: none;
      background: var(--accent);
      color: #fff;
      font-weight: 600;
      cursor: pointer;
      font-size: 0.9rem;
    }
    button:hover { background: var(--accent-hover); }
    pre {
      background: #090c12;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px;
      overflow-x: auto;
      font-size: 0.83rem;
      color: #cbd5e1;
      margin: 12px 0 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;
    }
    th, td {
      text-align: left;
      padding: 10px 8px;
      border-bottom: 1px solid var(--border);
    }
    th { color: var(--muted); font-weight: 500; }
    footer {
      margin-top: 36px;
      padding-top: 20px;
      border-top: 1px solid var(--border);
      color: var(--muted);
      font-size: 0.875rem;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>Autotouch AI — Inbound Webhook &amp; Lead Sync Starter</h1>
        <p class="subtitle">Receive form &amp; CRM webhooks, validate payloads, and sync leads &amp; companies to <a href="https://www.autotouch.ai" target="_blank" rel="noopener noreferrer">Autotouch AI</a>.</p>
      </div>
      <div class="nav-links">
        <a class="btn-link" href="/api/health">Health JSON</a>
        <a class="btn-link" href="https://www.autotouch.ai/docs/api/quickstart" target="_blank" rel="noopener noreferrer">API Quickstart</a>
        <a class="btn-link primary" href="https://www.autotouch.ai" target="_blank" rel="noopener noreferrer">Autotouch AI &rarr;</a>
      </div>
    </header>

    <section class="grid">
      <div class="card">
        <div class="metric-label">Sync Mode</div>
        <div class="metric-value"><span class="badge ${modeBadgeClass}">${modeLabel}</span></div>
      </div>
      <div class="card">
        <div class="metric-label">Webhook Endpoint</div>
        <div class="metric-value"><code>POST /api/webhook/inbound</code></div>
      </div>
      <div class="card">
        <div class="metric-label">Signature Verification</div>
        <div class="metric-value">${sigStatus}</div>
      </div>
      <div class="card">
        <div class="metric-label">Company Auto-Sync</div>
        <div class="metric-value">${companySyncStatus}</div>
      </div>
    </section>

    <div class="stack">
      <section class="card">
        <h2>Send Test Webhook</h2>
        <p class="subtitle" style="margin-top:0;margin-bottom:12px;">Test payload normalization and sync behavior against <code>POST /api/webhook/inbound</code>.</p>
        <textarea id="payload">{
  "email": "alex@acme.com",
  "full_name": "Alex Rivera",
  "title": "VP of Sales",
  "company_name": "Acme Corp",
  "company_domain": "acme.com",
  "phone_number": "+14155550199",
  "source": "demo_request_form",
  "notes": "Requested outbound automation walkthrough"
}</textarea>
        <button id="send-btn" type="button">Send Test Webhook</button>
        <pre id="response-output">Click "Send Test Webhook" to inspect the response.</pre>
      </section>

      <section class="card">
        <h2>Recent Webhook Deliveries</h2>
        <div id="events-container">Loading recent deliveries...</div>
      </section>

      <section class="card">
        <h2>Quick cURL Example</h2>
        <pre id="curl-example">curl -X POST "\${BASE_URL}/api/webhook/inbound" \\
  -H "Content-Type: application/json" \\
  -d '{
    "email": "alex@acme.com",
    "first_name": "Alex",
    "last_name": "Rivera",
    "title": "VP of Sales",
    "company_name": "Acme Corp",
    "company_domain": "acme.com",
    "source": "website_form"
  }'</pre>
      </section>
    </div>

    <footer>
      <span>Powered by <a href="https://www.autotouch.ai" target="_blank" rel="noopener noreferrer">Autotouch AI</a> — AI-first sales engagement for growing sales teams.</span>
      <span><a href="https://github.com/Autotouch-AI/autotouch-webhook-starter" target="_blank" rel="noopener noreferrer">GitHub Source (MIT)</a></span>
    </footer>
  </div>

  <script>
    function escapeHtml(value) {
      return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    async function loadEvents() {
      const container = document.getElementById("events-container");
      try {
        const res = await fetch("/api/events");
        const data = await res.json();
        const events = Array.isArray(data.events) ? data.events : [];
        if (events.length === 0) {
          container.innerHTML = '<p class="subtitle">No webhooks received yet in this runtime instance.</p>';
          return;
        }
        const rows = events.map((ev) => {
          const cls = ev.status === "synced" ? "badge-ok" : ev.status === "dry_run" ? "badge-warn" : "badge-err";
          return "<tr>" +
            "<td>" + escapeHtml(ev.receivedAt) + "</td>" +
            "<td>" + escapeHtml(ev.email) + "</td>" +
            "<td>" + escapeHtml(ev.source) + "</td>" +
            '<td><span class="badge ' + cls + '">' + escapeHtml(ev.status) + "</span></td>" +
            "<td>" + escapeHtml(ev.message) + "</td>" +
            "</tr>";
        }).join("");
        container.innerHTML = "<table><thead><tr><th>Time</th><th>Email</th><th>Source</th><th>Status</th><th>Detail</th></tr></thead><tbody>" + rows + "</tbody></table>";
      } catch (err) {
        container.textContent = "Failed to load events: " + String(err);
      }
    }

    document.getElementById("send-btn").addEventListener("click", async () => {
      const output = document.getElementById("response-output");
      const raw = document.getElementById("payload").value;
      output.textContent = "Sending...";
      try {
        const res = await fetch("/api/webhook/inbound", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: raw,
        });
        const text = await res.text();
        try {
          output.textContent = "HTTP " + res.status + "\\n" + JSON.stringify(JSON.parse(text), null, 2);
        } catch {
          output.textContent = "HTTP " + res.status + "\\n" + text;
        }
        await loadEvents();
      } catch (err) {
        output.textContent = "Request error: " + String(err);
      }
    });

    const curlEl = document.getElementById("curl-example");
    if (curlEl && window.location && window.location.origin && window.location.origin.startsWith("http")) {
      curlEl.textContent = curlEl.textContent.replace("\${BASE_URL}", window.location.origin);
    }

    loadEvents();
  </script>
</body>
</html>`;
}
