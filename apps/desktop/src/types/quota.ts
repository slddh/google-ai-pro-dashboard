export type DataTrustLevel =
  | "browser_bridge"
  | "official_api"
  | "external_adapter"
  | "entitlement";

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

export interface BenefitItem {
  id: string;
  category: string;
  name: string;
  description: string;
  trust_level: DataTrustLevel;
  status: BenefitStatus;
  metrics: QuotaMetric[];
  portal_url: string;
  pinned_to_widget: boolean;
  updated_at: string | null;
  is_stale: boolean;
  is_demo: boolean;
  error_message: string | null;
  source_note: string | null;
}

export interface WindowPosition {
  x: number;
  y: number;
}

export interface AppSettings {
  bridge_port: number;
  bridge_token: string;
  display_mode: "widget" | "minibar";
  widget_locked: boolean;
  widget_opacity: number;
  widget_position: WindowPosition | null;
  minibar_position: WindowPosition | null;
  low_quota_threshold_pct: number;
  external_adapter_url: string;
  autostart_enabled: boolean;
  pinned_ids: string[];
}

export interface SettingsPatch {
  display_mode?: "widget" | "minibar";
  widget_locked?: boolean;
  widget_opacity?: number;
  low_quota_threshold_pct?: number;
  external_adapter_url?: string;
  autostart_enabled?: boolean;
}

export interface DashboardState {
  benefits: BenefitItem[];
  settings: AppSettings;
  bridge_url: string;
  last_sync_at: string | null;
  has_demo_data: boolean;
}

export interface HistoryPoint {
  id: number;
  benefit_id: string;
  metric_label: string;
  remaining_pct: number | null;
  remaining_value: number | null;
  total_value: number | null;
  unit: string | null;
  recorded_at: string;
}

export interface ExternalRefreshResult {
  ok: boolean;
  updated_count: number;
  message: string;
}
