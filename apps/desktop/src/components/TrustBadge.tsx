import type { BenefitStatus, DataTrustLevel } from "../types/quota";

interface TrustBadgeProps {
  trustLevel: DataTrustLevel;
  status: BenefitStatus;
  isDemo?: boolean;
  compact?: boolean;
}

const TRUST_MAP: Record<DataTrustLevel, { label: string; cls: string }> = {
  browser_bridge: {
    label: "浏览器同步",
    cls: "bg-sky-500/15 text-sky-300 border-sky-400/25",
  },
  official_api: {
    label: "官方 API",
    cls: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
  },
  external_adapter: {
    label: "外部只读源",
    cls: "bg-violet-500/15 text-violet-300 border-violet-400/25",
  },
  entitlement: {
    label: "仅权益状态",
    cls: "bg-slate-500/20 text-slate-300 border-slate-400/20",
  },
};

const STATUS_MAP: Record<BenefitStatus, { label: string; cls: string } | null> = {
  ok: null,
  stale: {
    label: "已过期",
    cls: "bg-amber-500/20 text-amber-300 border-amber-400/30",
  },
  needs_login: {
    label: "需登录",
    cls: "bg-rose-500/20 text-rose-300 border-rose-400/30",
  },
  unavailable: {
    label: "待同步",
    cls: "bg-slate-700/60 text-slate-300 border-slate-500/30",
  },
  active_only: {
    label: "已激活",
    cls: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
  },
};

export function TrustBadge({
  trustLevel,
  status,
  isDemo,
  compact = false,
}: TrustBadgeProps) {
  const trust = TRUST_MAP[trustLevel];
  const statusInfo = STATUS_MAP[status];
  const sizeCls = compact ? "text-[10px] px-1.5 py-0.5" : "text-[11px] px-2 py-0.5";

  return (
    <div className="flex flex-wrap items-center gap-1">
      {isDemo && (
        <span
          className={`rounded-full border border-fuchsia-400/35 bg-fuchsia-500/20 font-medium text-fuchsia-200 ${sizeCls}`}
        >
          演示数据
        </span>
      )}
      <span className={`rounded-full border font-medium ${trust.cls} ${sizeCls}`}>
        {trust.label}
      </span>
      {statusInfo && (
        <span className={`rounded-full border font-medium ${statusInfo.cls} ${sizeCls}`}>
          {statusInfo.label}
        </span>
      )}
    </div>
  );
}
