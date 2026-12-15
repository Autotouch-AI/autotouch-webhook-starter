import type {
  AppConfig,
  AuthCheckResponse,
  AutotouchCompany,
  AutotouchLead,
  NormalizedLeadInput,
  SyncOutcome,
} from "./types.js";

export type FetchLike = typeof fetch;

export class AutotouchApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "AutotouchApiError";
    this.status = status;
    this.body = body;
  }
}

export class AutotouchClient {
  private readonly apiKey: string;
  private readonly apiBaseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: { apiKey: string; apiBaseUrl: string; fetchImpl?: FetchLike }) {
    this.apiKey = options.apiKey;
    this.apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const url = `${this.apiBaseUrl}${path}`;
    const response = await this.fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }

    if (!response.ok) {
      const detail =
        typeof parsed === "object" && parsed !== null && "detail" in parsed
          ? String((parsed as { detail: unknown }).detail)
          : `Autotouch API request failed with HTTP ${response.status}`;
      throw new AutotouchApiError(detail, response.status, parsed);
    }

    return parsed as T;
  }

  async checkAuth(): Promise<AuthCheckResponse> {
    return this.request<AuthCheckResponse>("GET", "/auth/check");
  }

  async findLeadByEmail(email: string): Promise<AutotouchLead | null> {
    const result = await this.request<{ leads?: AutotouchLead[] }>("POST", "/leads/query", {
      search: email,
      pagination: { limit: 10 },
    });
    const leads = result.leads ?? [];
    const target = email.toLowerCase();
    return leads.find((item) => item.email?.toLowerCase() === target) ?? null;
  }

  async createLead(lead: NormalizedLeadInput): Promise<AutotouchLead> {
    const payload = buildLeadPayload(lead);
    return this.request<AutotouchLead>("POST", "/leads/", payload);
  }

  async updateLead(leadId: string, lead: NormalizedLeadInput): Promise<AutotouchLead> {
    const payload = buildLeadPayload(lead);
    return this.request<AutotouchLead>("PUT", `/leads/${encodeURIComponent(leadId)}`, payload);
  }

  async findCompanyByDomain(domain: string): Promise<AutotouchCompany | null> {
    const result = await this.request<{ companies?: AutotouchCompany[] }>("POST", "/companies/query", {
      search: domain,
      limit: 10,
    });
    const companies = result.companies ?? [];
    const target = domain.toLowerCase();
    return companies.find((item) => item.domain?.toLowerCase() === target) ?? null;
  }

  async createCompany(input: { name?: string; domain?: string; city?: string; state?: string; country?: string }): Promise<AutotouchCompany> {
    const payload: Record<string, unknown> = {};
    if (input.name) payload.name = input.name;
    if (input.domain) payload.domain = input.domain;
    if (input.city) payload.city = input.city;
    if (input.state) payload.state = input.state;
    if (input.country) payload.country = input.country;
    return this.request<AutotouchCompany>("POST", "/companies/", payload);
  }
}

function buildLeadPayload(lead: NormalizedLeadInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    email: lead.email,
  };
  if (lead.first_name) payload.first_name = lead.first_name;
  if (lead.last_name) payload.last_name = lead.last_name;
  if (lead.title) payload.title = lead.title;
  if (lead.company_name) payload.company_name = lead.company_name;
  if (lead.company_domain) payload.company_domain = lead.company_domain;
  if (lead.phone_number) payload.phone_number = lead.phone_number;
  if (lead.linkedin_url) payload.linkedin_url = lead.linkedin_url;
  if (lead.city) payload.city = lead.city;
  if (lead.state) payload.state = lead.state;
  if (lead.country) payload.country = lead.country;
  if (lead.notes) payload.notes = lead.notes;
  if (lead.custom_fields) payload.custom_fields = lead.custom_fields;
  return payload;
}

export async function syncLeadToAutotouch(
  lead: NormalizedLeadInput,
  config: AppConfig,
  fetchImpl: FetchLike = fetch,
): Promise<SyncOutcome> {
  if (config.dryRun || !config.apiKey) {
    return {
      mode: "dry_run",
      leadAction: "dry_run",
      companyAction: config.syncCompanies && (lead.company_domain || lead.company_name) ? "dry_run" : "skipped",
      lead: {
        id: "lead_dry_run_preview",
        ...lead,
      },
      ...(config.syncCompanies && (lead.company_domain || lead.company_name)
        ? {
            company: {
              id: "comp_dry_run_preview",
              name: lead.company_name ?? lead.company_domain,
              domain: lead.company_domain,
            },
          }
        : {}),
    };
  }

  const client = new AutotouchClient({
    apiKey: config.apiKey,
    apiBaseUrl: config.apiBaseUrl,
    fetchImpl,
  });

  let company: AutotouchCompany | undefined;
  let companyAction: SyncOutcome["companyAction"] = "skipped";

  if (config.syncCompanies && lead.company_domain) {
    const existingCompany = await client.findCompanyByDomain(lead.company_domain);
    if (existingCompany) {
      company = existingCompany;
      companyAction = "existing";
    } else {
      company = await client.createCompany({
        name: lead.company_name ?? lead.company_domain,
        domain: lead.company_domain,
        city: lead.city,
        state: lead.state,
        country: lead.country,
      });
      companyAction = "created";
    }
  }

  const existingLead = await client.findLeadByEmail(lead.email);
  if (existingLead?.id) {
    const updated = await client.updateLead(existingLead.id, lead);
    return {
      mode: "live",
      leadAction: "updated",
      companyAction,
      lead: updated,
      ...(company ? { company } : {}),
    };
  }

  const created = await client.createLead(lead);
  return {
    mode: "live",
    leadAction: "created",
    companyAction,
    lead: created,
    ...(company ? { company } : {}),
  };
}
