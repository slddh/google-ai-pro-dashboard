import { LayoutDashboard, Maximize2 } from "lucide-react";
import { useDashboardState } from "../hooks/useDashboardState";
import { getPrimaryHeadline, getQuotaTone } from "../utils/format";

export function MiniBarView() {
  const { state, actions } = useDashboardState();

  if (!state) {
    return (
      <div
        data-tauri-drag-region
        className="flex h-full w-full items-center justify-center rounded-full border border-white/15 bg-slate-950/90 px-4 text-xs text-slate-300 backdrop-blur-xl"
      >
        Google AI Pro 迷你条加载中...
      </div>
    );
  }

  const pinned = state.benefits.filter((b) => b.pinned_to_widget).slice(0, 4);
  const items = pinned.length > 0 ? pinned : state.benefits.slice(0, 4);
  const bgAlpha = Math.max(0.55, Math.min(0.98, state.settings.widget_opacity));

  return (
    <div
      data-tauri-drag-region
      className="flex h-full w-full cursor-grab items-center justify-between gap-3 rounded-full border border-white/15 px-4 text-xs text-slate-100 backdrop-blur-2xl active:cursor-grabbing"
      style={{ backgroundColor: `rgba(9, 13, 28, ${bgAlpha})` }}
    >
      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
        <span className="h-2 w-2 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
        {items.map((item, idx) => {
          const firstMetric = item.metrics[0];
          const tone = getQuotaTone(
            firstMetric?.remaining_pct ?? null,
            item.is_stale
          );
          return (
            <div key={item.id} className="flex shrink-0 items-center gap-1.5">
              {idx > 0 && <span className="text-white/15">|</span>}
              <span className="text-slate-400">{item.name.replace("Google ", "")}</span>
              <span className={`font-semibold tabular-nums ${tone.text}`}>
                {getPrimaryHeadline(item)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => void actions.switchMode("widget")}
          title="切换回桌面贴底大卡片"
          className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-cyan-300"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void actions.openDashboard()}
          title="打开完整权益中心"
          className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-cyan-300"
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
