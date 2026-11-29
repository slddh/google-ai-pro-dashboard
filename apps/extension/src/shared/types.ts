export type BenefitStatus =
  | "ok"
  | "stale"
  | "needs_login"
  | "unavailable"
  | "active_only";

export interface QuotaMetric {
  label: string;
  remaining_pct: number | null;
  remaining_value: number | null;
  total_value: number | null;
  unit: string | null;
  reset_at: string | null;
}

export interface IngestItem {
  id: string;
  trust_level: "browser_bridge" | "entitlement";
  status: BenefitStatus;
  metrics: QuotaMetric[];
  updated_at?: string;
  is_demo?: boolean;
  error_message?: string;
  source_note?: string;
}

export interface SyncTargetConfig {
  id: string;
  label: string;
  url: string;
  defaultEnabled: boolean;
}

export interface SyncLogEntry {
  targetId: string;
  label: string;
  status: BenefitStatus | "error";
  summary: string;
  at: string;
}

export interface BridgeSettings {
  bridgeUrl: string;
  bridgeToken: string;
  enabledTargets: string[];
  lastLogs: SyncLogEntry[];
  lastDiagnostic: string;
}
