import { ExternalLink, Pin, PinOff } from "lucide-react";
import type { BenefitItem } from "../types/quota";
import { formatMetricValue, formatRelativeTime, getQuotaTone } from "../utils/format";
import { CountdownText } from "./CountdownText";
import { TrustBadge } from "./TrustBadge";

interface QuotaCardProps {
  item: BenefitItem;
  compact?: boolean;
  onOpenUrl: (url: string) => void;
  onTogglePin?: (id: string, pinned: boolean) => void;
}

export function QuotaCard({
  item,
  compact = false,
  onOpenUrl,
  onTogglePin,
}: QuotaCardProps) {
  const hasMetrics = item.metrics.length > 0;

  return (
    <div
      className={`group rounded-2xl border border-white/10 bg-slate-900/55 transition-colors hover:border-cyan-400/30 hover:bg-slate-900/75 ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3
              className={`truncate font-semibold text-slate-100 ${
                compact ? "text-[13px]" : "text-sm"
              }`}
            >
              {item.name}
            </h3>
          </div>
          {!compact && (
            <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">
              {item.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {onTogglePin && (
            <button
              type="button"
              onClick={() => onTogglePin(item.id, !item.pinned_to_widget)}
              title={item.pinned_to_widget ? "从桌面挂件取消钉选" : "钉选到桌面挂件"}
              className={`rounded-lg p-1.5 transition-colors ${
                item.pinned_to_widget
                  ? "bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30"
                  : "text-slate-400 hover:bg-white/10 hover:text-slate-200"
              }`}
            >
              {item.pinned_to_widget ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenUrl(item.portal_url)}
            title="在浏览器中打开官方页面"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-cyan-300"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2">
        <TrustBadge
          trustLevel={item.trust_level}
          status={item.status}
          isDemo={item.is_demo}
          compact={compact}
        />
      </div>

      {hasMetrics ? (
        <div className="mt-2.5 space-y-2">
          {item.metrics.map((metric) => {
            const pct = metric.remaining_pct;
            const tone = getQuotaTone(pct, item.is_stale);
            const barWidth =
              pct !== null ? `${Math.max(3, Math.min(100, pct))}%` : "0%";
            return (
              <div key={metric.label} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="text-slate-300">{metric.label}</span>
                  <span className={`font-semibold tabular-nums ${tone.text}`}>
                    {formatMetricValue(metric)}
                  </span>
                </div>
                {pct !== null && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${tone.bar} ${tone.glow}`}
                      style={{ width: barWidth }}
                    />
                  </div>
                )}
                {metric.reset_at && (
                  <div className="flex justify-end">
                    <CountdownText
                      resetAt={metric.reset_at}
                      className="text-[11px] text-slate-400"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-2.5 flex items-center justify-between rounded-xl bg-white/[0.03] px-2.5 py-2 text-xs text-slate-400">
          <span>
            {item.status === "needs_login"
              ? "需先在 Chrome 登录官方页"
              : item.status === "active_only"
                ? "Google AI Pro 包含此权益（官方无公开剩余数）"
                : "等待扩展同步或外部源接入"}
          </span>
        </div>
      )}

      {item.error_message && (
        <p className="mt-2 truncate text-[11px] text-rose-300/90" title={item.error_message}>
          {item.error_message}
        </p>
      )}

      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
        <span>{item.category}</span>
        <span>更新：{formatRelativeTime(item.updated_at)}</span>
      </div>
    </div>
  );
}
