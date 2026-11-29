import {
  EyeOff,
  LayoutDashboard,
  Lock,
  Minus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { QuotaCard } from "../components/QuotaCard";
import { useDashboardState } from "../hooks/useDashboardState";
import { formatRelativeTime } from "../utils/format";

export function DesktopWidgetView() {
  const { state, loading, error, actions } = useDashboardState();

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-3xl border border-white/15 bg-slate-950/80 text-xs text-slate-300 backdrop-blur-xl">
        正在加载 Google AI Pro 权益数据...
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-3xl border border-rose-500/30 bg-slate-950/85 p-4 text-center text-xs text-rose-200 backdrop-blur-xl">
        <p>{error || "无法读取状态"}</p>
      </div>
    );
  }

  const pinned = state.benefits.filter((b) => b.pinned_to_widget);
  const displayList = pinned.length > 0 ? pinned : state.benefits.slice(0, 4);
  const bgAlpha = Math.max(0.35, Math.min(0.98, state.settings.widget_opacity));
  const hasAnyRealSync = state.benefits.some(
    (b) => !b.is_demo && b.metrics.length > 0
  );

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden rounded-3xl border border-white/15 text-slate-100 backdrop-blur-2xl"
      style={{ backgroundColor: `rgba(9, 13, 28, ${bgAlpha})` }}
    >
      {/* 顶部拖拽栏与模式切换 */}
      <div
        data-tauri-drag-region
        className="flex cursor-grab items-center justify-between border-b border-white/10 px-3.5 py-2.5 active:cursor-grabbing"
      >
        <div data-tauri-drag-region className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          <span
            data-tauri-drag-region
            className="text-xs font-semibold tracking-wide text-slate-100"
          >
            Google AI Pro
          </span>
          <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
            {formatRelativeTime(state.last_sync_at)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void actions.switchMode("minibar")}
            title="切换为迷你置顶条"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-cyan-300"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void actions.toggleLock(!state.settings.widget_locked)}
            title="锁定挂件防误触（可通过系统托盘解锁）"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-amber-300"
          >
            <Lock className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void actions.openDashboard()}
            title="打开完整管理面板"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-cyan-300"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void actions.hideWidget()}
            title="隐藏挂件（可在托盘重新显示）"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-rose-300"
          >
            <EyeOff className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 演示数据提示条 */}
      {state.has_demo_data && (
        <div className="flex items-center justify-between border-b border-fuchsia-400/20 bg-fuchsia-500/10 px-3.5 py-1.5 text-[11px] text-fuchsia-200">
          <span>当前为演示预览数据，非真实账户余额</span>
          <button
            type="button"
            onClick={() => void actions.clearDemo()}
            className="inline-flex items-center gap-1 rounded-md bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] hover:bg-fuchsia-500/35"
          >
            <Trash2 className="h-3 w-3" />
            清除
          </button>
        </div>
      )}

      {/* 核心钉选额度卡片区 */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {displayList.map((item) => (
          <QuotaCard
            key={item.id}
            item={item}
            compact
            onOpenUrl={(url) => void actions.openUrl(url)}
          />
        ))}

        {!hasAnyRealSync && !state.has_demo_data && (
          <div className="rounded-2xl border border-cyan-400/20 bg-cyan-500/10 p-3 text-xs text-cyan-100">
            <p className="font-medium">尚未收到真实同步数据</p>
            <p className="mt-1 text-[11px] leading-relaxed text-cyan-200/80">
              点击右上角进入完整面板配置 Chrome 扩展，即可在浏览器一键同步所有官方额度。
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => void actions.openDashboard()}
                className="flex-1 rounded-lg bg-cyan-500/25 px-2.5 py-1.5 text-[11px] font-medium text-cyan-100 hover:bg-cyan-500/35"
              >
                打开配对向导
              </button>
              <button
                type="button"
                onClick={() => void actions.injectDemo()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
              >
                <Sparkles className="h-3 w-3" />
                预览示例
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 底部精简页脚 */}
      <div className="flex items-center justify-between border-t border-white/10 px-3.5 py-2 text-[11px] text-slate-400">
        <span>已钉选 {displayList.length} 项核心权益</span>
        <button
          type="button"
          onClick={() => void actions.openDashboard()}
          className="text-cyan-300 hover:text-cyan-200"
        >
          管理全部 {state.benefits.length} 项 →
        </button>
      </div>
    </div>
  );
}
