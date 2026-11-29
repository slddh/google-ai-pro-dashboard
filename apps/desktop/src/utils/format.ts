import type { BenefitItem, QuotaMetric } from "../types/quota";

/** 格式化单条额度指标的数值文本 */
export function formatMetricValue(metric: QuotaMetric): string {
  if (metric.remaining_value !== null && metric.total_value !== null) {
    const unit = metric.unit ?? "";
    if (unit === "%") {
      return `${Math.round(metric.remaining_value)}%`;
    }
    const rem = Number.isInteger(metric.remaining_value)
      ? metric.remaining_value.toString()
      : metric.remaining_value.toFixed(2);
    const tot = Number.isInteger(metric.total_value)
      ? metric.total_value.toString()
      : metric.total_value.toFixed(2);
    return `${rem} / ${tot} ${unit}`.trim();
  }
  if (metric.remaining_value !== null) {
    const unit = metric.unit ?? "";
    const rem = Number.isInteger(metric.remaining_value)
      ? metric.remaining_value.toString()
      : metric.remaining_value.toFixed(2);
    return `${rem} ${unit}`.trim();
  }
  if (metric.remaining_pct !== null) {
    return `${Math.round(metric.remaining_pct)}%`;
  }
  return "待同步";
}

/** 根据剩余百分比返回进度条与数字的健康色彩类 */
export function getQuotaTone(pct: number | null, isStale = false): {
  bar: string;
  text: string;
  glow: string;
} {
  if (isStale || pct === null) {
    return {
      bar: "bg-slate-400/50",
      text: "text-slate-300",
      glow: "",
    };
  }
  if (pct <= 20) {
    return {
      bar: "bg-gradient-to-r from-rose-500 to-orange-400",
      text: "text-rose-300",
      glow: "shadow-[0_0_12px_rgba(244,63,94,0.35)]",
    };
  }
  if (pct <= 50) {
    return {
      bar: "bg-gradient-to-r from-amber-400 to-yellow-300",
      text: "text-amber-200",
      glow: "shadow-[0_0_10px_rgba(251,191,36,0.25)]",
    };
  }
  return {
    bar: "bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-400",
    text: "text-cyan-200",
    glow: "shadow-[0_0_12px_rgba(56,189,248,0.28)]",
  };
}

/** 格式化相对同步时间 */
export function formatRelativeTime(iso: string | null): string {
  if (!iso) return "尚未同步";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "时间未知";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "刚刚";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} 天前`;
}

/** 格式化距离 reset_at 的倒计时 */
export function formatCountdown(iso: string | null, nowMs: number): string | null {
  if (!iso) return null;
  const target = Date.parse(iso);
  if (Number.isNaN(target)) return null;
  const diffSec = Math.floor((target - nowMs) / 1000);
  if (diffSec <= 0) return "即将重置";

  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);

  if (days > 0) return `${days}天 ${hours}小时后重置`;
  if (hours > 0) return `${hours}小时 ${mins}分后重置`;
  return `${Math.max(1, mins)}分钟后重置`;
}

/** 获取某个权益卡片最具代表性的首条数值（用于迷你置顶条） */
export function getPrimaryHeadline(item: BenefitItem): string {
  if (item.metrics.length > 0) {
    return formatMetricValue(item.metrics[0]);
  }
  switch (item.status) {
    case "needs_login":
      return "需登录";
    case "active_only":
      return "已激活";
    default:
      return "待同步";
  }
}
