export interface AppConfig {
  apiKey: string | null;
  apiBaseUrl: string;
  webhookSigningSecret: string | null;
  syncCompanies: boolean;
  dryRun: boolean;
  port: number;
}

export interface AuthCheckResponse {
  ok: boolean;
  auth_type?: string;
  user_id?: string;
  email?: string;
  organization_id?: string;
  api_key_id?: string;
  api_key_name?: string;
  granted_scopes?: string[];
  missing_sales_scopes?: string[];
}

export interface AutotouchLead {
  id?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  title?: string;
  company_name?: string;
  company_domain?: string;
  company_id?: string;
  linkedin_url?: string;
  phone_number?: string;
  primary_phone?: string;
  city?: string;
  state?: string;
  country?: string;
  lead_status?: string;
  notes?: string;
  custom_fields?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface AutotouchCompany {
  id?: string;
  name?: string;
  domain?: string;
  industry?: string;
  employee_count?: string | number | null;
  phone?: string;
  linkedin_url?: string;
  city?: string;
  state?: string;
  country?: string;
  custom_fields?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface NormalizedLeadInput {
  email: string;
  first_name?: string;
  last_name?: string;
  title?: string;
  company_name?: string;
  company_domain?: string;
  phone_number?: string;
  linkedin_url?: string;
  city?: string;
  state?: string;
  country?: string;
  notes?: string;
  source: string;
  custom_fields?: Record<string, unknown>;
}

export interface ValidationResult {
  ok: boolean;
  lead?: NormalizedLeadInput;
  errors: string[];
}

export interface SyncOutcome {
  mode: "live" | "dry_run";
  leadAction: "created" | "updated" | "dry_run";
  companyAction: "created" | "existing" | "skipped" | "dry_run";
  lead: AutotouchLead;
  company?: AutotouchCompany;
}

export interface DeliveryEvent {
  id: string;
  receivedAt: string;
  source: string;
  email: string;
  companyDomain?: string;
  status: "synced" | "dry_run" | "rejected" | "error";
  leadAction?: SyncOutcome["leadAction"];
  companyAction?: SyncOutcome["companyAction"];
  leadId?: string;
  companyId?: string;
  message: string;
}
