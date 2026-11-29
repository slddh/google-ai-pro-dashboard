import type { HistoryPoint } from "../types/quota";

interface HistoryChartProps {
  points: HistoryPoint[];
  metricLabel?: string;
}

/** 纯 SVG 轻量历史趋势折线图，零外部图表库依赖 */
export function HistoryChart({ points, metricLabel }: HistoryChartProps) {
  const valid = points.filter((p) => p.remaining_pct !== null);
  if (valid.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-white/10 bg-slate-900/40 text-sm text-slate-400">
        该权益暂无可绘制的真实历史采样点，完成几次同步后将自动生成趋势曲线。
      </div>
    );
  }

  const width = 680;
  const height = 210;
  const padX = 36;
  const padY = 20;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const coords = valid.map((p, idx) => {
    const x =
      valid.length === 1
        ? padX + chartW / 2
        : padX + (idx / (valid.length - 1)) * chartW;
    const pct = Math.max(0, Math.min(100, p.remaining_pct ?? 0));
    const y = padY + ((100 - pct) / 100) * chartH;
    return { x, y, pct, label: p.metric_label, at: p.recorded_at };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padY + chartH).toFixed(1)} ` +
    `L ${coords[0].x.toFixed(1)} ${(padY + chartH).toFixed(1)} Z`;

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span>{metricLabel || valid[0].metric_label} — 剩余百分比趋势</span>
        <span>共 {valid.length} 次真实采样</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-52 w-full overflow-visible">
        <defs>
          <linearGradient id="quotaAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padY + ((100 - tick) / 100) * chartH;
          return (
            <g key={tick}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="rgba(148,163,184,0.14)"
                strokeDasharray="3 4"
              />
              <text
                x={padX - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px]"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        {coords.length > 1 && <path d={areaPath} fill="url(#quotaAreaGrad)" />}
        {coords.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="3.5" fill="#7dd3fc" stroke="#0f172a" strokeWidth="1.5">
              <title>{`${c.label}: ${c.pct.toFixed(1)}% (${c.at})`}</title>
            </circle>
          </g>
        ))}
      </svg>
    </div>
  );
}
