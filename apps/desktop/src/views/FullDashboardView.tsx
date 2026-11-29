import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bell,
  Check,
  Chrome,
  Copy,
  Layers,
  Lock,
  Monitor,
  RefreshCw,
  Settings2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { HistoryChart } from "../components/HistoryChart";
import { QuotaCard } from "../components/QuotaCard";
import { useDashboardState } from "../hooks/useDashboardState";
import type { HistoryPoint } from "../types/quota";
import { formatRelativeTime } from "../utils/format";

type TabKey = "overview" | "history" | "bridge" | "settings";

export function FullDashboardView() {
  const { state, loading, error, actions } = useDashboardState();
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [selectedCategory, setSelectedCategory] = useState<string>("全部");
  const [copiedToken, setCopiedToken] = useState(false);
  const [adapterInput, setAdapterInput] = useState("");
  const [adapterMsg, setAdapterMsg] = useState<string | null>(null);
  const [selectedHistoryId, setSelectedHistoryId] = useState("gemini.web");
  const [historyDays, setHistoryDays] = useState(30);
  const [historyPoints, setHistoryPoints] = useState<HistoryPoint[]>([]);

  useEffect(() => {
    if (state?.settings.external_adapter_url !== undefined) {
      setAdapterInput(state.settings.external_adapter_url);
    }
  }, [state?.settings.external_adapter_url]);

  useEffect(() => {
    if (activeTab !== "history" || !state) return;
    void actions.getHistory(selectedHistoryId, historyDays).then(setHistoryPoints);
  }, [activeTab, selectedHistoryId, historyDays, state?.last_sync_at]);

  const categories = useMemo(() => {
    if (!state) return ["全部"];
    const set = new Set(state.benefits.map((b) => b.category));
    return ["全部", ...Array.from(set)];
  }, [state]);

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 text-sm text-slate-300">
        正在初始化 Google AI Pro Dashboard...
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 p-6 text-sm text-rose-300">
        {error || "初始化失败"}
      </div>
    );
  }

  const filteredBenefits =
    selectedCategory === "全部"
      ? state.benefits
      : state.benefits.filter((b) => b.category === selectedCategory);

  const quantitativeCount = state.benefits.filter(
    (b) => !b.is_demo && b.metrics.length > 0
  ).length;
  const pinnedCount = state.benefits.filter((b) => b.pinned_to_widget).length;

  const handleCopyToken = async () => {
    await navigator.clipboard.writeText(state.settings.bridge_token);
    setCopiedToken(true);
    window.setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleSaveAndRefreshAdapter = async () => {
    await actions.updateSettings({ external_adapter_url: adapterInput });
    if (adapterInput.trim()) {
      const res = await actions.refreshExternal();
      setAdapterMsg(res.message);
    } else {
      setAdapterMsg("已清除外部适配器配置");
    }
  };

  const navItems: Array<{ key: TabKey; label: string; icon: typeof Layers }> = [
    { key: "overview", label: "全权益总览", icon: Layers },
    { key: "history", label: "历史趋势", icon: Activity },
    { key: "bridge", label: "浏览器同步桥", icon: Chrome },
    { key: "settings", label: "桌面挂件与预警", icon: Settings2 },
  ];

  return (
    <div className="flex h-full w-full bg-slate-950 text-slate-100">
      {/* 左侧导航栏 */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-white/10 bg-slate-950/90 p-4">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500/30 to-indigo-500/30 border border-cyan-400/30">
            <Sparkles className="h-4 w-4 text-cyan-300" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-white">
              Google AI Pro
            </h1>
            <p className="text-[11px] text-slate-400">Windows 桌面权益中心</p>
          </div>
        </div>

        <nav className="mt-6 flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                  active
                    ? "bg-cyan-500/15 font-medium text-cyan-200 border border-cyan-400/25"
                    : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span>本地同步桥</span>
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              运行中
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>桌面已钉选</span>
            <span className="text-slate-200">{pinnedCount} 项</span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>最近同步</span>
            <span className="text-slate-200">
              {formatRelativeTime(state.last_sync_at)}
            </span>
          </div>
        </div>
      </aside>

      {/* 右侧主内容区 */}
      <main className="flex-1 overflow-y-auto p-6">
        {state.has_demo_data && (
          <div className="mb-5 flex items-center justify-between rounded-2xl border border-fuchsia-400/30 bg-fuchsia-500/10 px-4 py-3 text-xs text-fuchsia-100">
            <span>
              当前面板包含<strong>演示预览数据</strong>（仅用于预览桌面卡片效果，不代表真实账户余量）。
            </span>
            <button
              type="button"
              onClick={() => void actions.clearDemo()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-fuchsia-500/25 px-3 py-1.5 font-medium hover:bg-fuchsia-500/35"
            >
              <Trash2 className="h-3.5 w-3.5" />
              清除演示数据
            </button>
          </div>
        )}

        {activeTab === "overview" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-white">
                  全权益总览（共 {state.benefits.length} 项）
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  已获取真实量化指标 {quantitativeCount} 项 · 点击卡片右上角图钉可自由定制 Windows 桌面显示内容
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void actions.refresh()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  刷新视图
                </button>
                <button
                  type="button"
                  onClick={() => void actions.injectDemo()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-cyan-500/15 px-3 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  预览演示数据
                </button>
              </div>
            </div>

            {/* 分类筛选胶囊 */}
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    selectedCategory === cat
                      ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/35"
                      : "bg-white/5 text-slate-400 border border-white/10 hover:text-slate-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredBenefits.map((item) => (
                <QuotaCard
                  key={item.id}
                  item={item}
                  onOpenUrl={(url) => void actions.openUrl(url)}
                  onTogglePin={(id, pin) => void actions.togglePin(id, pin)}
                />
              ))}
            </div>
          </div>
        )}

        {activeTab === "history" && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-white">额度消耗历史趋势</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                本地 SQLite 自动保留过去 90 天的真实同步记录（演示数据不会写入历史曲线）
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedHistoryId}
                onChange={(e) => setSelectedHistoryId(e.target.value)}
                className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-400"
              >
                {state.benefits
                  .filter((b) => b.trust_level !== "entitlement")
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}（{b.category}）
                    </option>
                  ))}
              </select>

              <div className="flex rounded-xl border border-white/10 bg-slate-900 p-1 text-xs">
                {[7, 30, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setHistoryDays(d)}
                    className={`rounded-lg px-3 py-1 transition-colors ${
                      historyDays === d
                        ? "bg-cyan-500/25 text-cyan-200"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    近 {d} 天
                  </button>
                ))}
              </div>
            </div>

            <HistoryChart points={historyPoints} />
          </div>
        )}

        {activeTab === "bridge" && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-bold text-white">
                Chrome 扩展采集桥（Browser Bridge）
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                仅在本地回环地址监听，使用 Chrome 已登录态进行只读提取，不触碰密码与 Cookie。
              </p>
            </div>

            <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/60 p-5">
              <div>
                <label className="text-xs font-medium text-slate-400">
                  本地接收地址
                </label>
                <div className="mt-1.5 rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-cyan-300">
                  {state.bridge_url}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-400">
                  配对密钥（X-Bridge-Token）
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex-1 truncate rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-200">
                    {state.settings.bridge_token}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyToken()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/20 px-3.5 py-2.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30"
                  >
                    {copiedToken ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedToken ? "已复制" : "复制"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void actions.regenerateToken()}
                    className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs text-slate-300 hover:bg-white/10"
                  >
                    重置 Token
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs leading-relaxed text-slate-300">
                <p className="font-semibold text-white">首次配对步骤：</p>
                <ol className="mt-2 list-decimal space-y-1 pl-4">
                  <li>
                    打开 Chrome 浏览器的 <code className="text-cyan-300">chrome://extensions</code>，开启右上角<strong>开发者模式</strong>；
                  </li>
                  <li>
                    点击<strong>加载已解压的扩展程序</strong>，选择本项目的 <code className="text-cyan-300">apps/extension/dist</code> 目录；
                  </li>
                  <li>
                    点击扩展图标打开弹窗，粘贴上方 <code className="text-cyan-300">X-Bridge-Token</code> 并保存；
                  </li>
                  <li>
                    确保已在 Chrome 登录 Google 账号后，点击<strong>「一键同步已选权益」</strong>，Windows 桌面将毫秒级自动更新。
                  </li>
                </ol>
              </div>
            </div>

            {/* 可选外部本地适配器 */}
            <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/60 p-5">
              <h3 className="text-sm font-semibold text-white">
                可选：外部只读适配器（如 Antigravity / onWatch JSON 导出）
              </h3>
              <p className="text-xs text-slate-400">
                如果你本机同时运行了第三方开源监控导出端（如 <code className="text-slate-300">http://127.0.0.1:xxxx/snapshot.json</code>），可在此填写后手动拉取。
              </p>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={adapterInput}
                  onChange={(e) => setAdapterInput(e.target.value)}
                  placeholder="例如 http://127.0.0.1:9210/api/snapshot"
                  className="flex-1 rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2 text-xs text-slate-100 outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveAndRefreshAdapter()}
                  className="rounded-xl bg-violet-500/25 px-4 py-2 text-xs font-medium text-violet-200 hover:bg-violet-500/35"
                >
                  保存并拉取
                </button>
              </div>
              {adapterMsg && (
                <p className="text-xs text-cyan-300">{adapterMsg}</p>
              )}
            </div>
          </div>
        )}

        {activeTab === "settings" && (
          <div className="max-w-2xl space-y-5">
            <div>
              <h2 className="text-xl font-bold text-white">桌面挂件与预警设置</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                调整 Windows 桌面显示形态、透明度、低额度 Toast 提醒与开机自启
              </p>
            </div>

            <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/60 p-5 text-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-white">桌面展示模式</p>
                  <p className="text-xs text-slate-400">
                    贴底透明卡片适合长期驻留桌面，迷你条适合置顶紧盯关键额度
                  </p>
                </div>
                <div className="flex rounded-xl border border-white/10 bg-slate-950 p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => void actions.switchMode("widget")}
                    className={`rounded-lg px-3 py-1.5 ${
                      state.settings.display_mode === "widget"
                        ? "bg-cyan-500/25 text-cyan-200"
                        : "text-slate-400"
                    }`}
                  >
                    桌面挂件
                  </button>
                  <button
                    type="button"
                    onClick={() => void actions.switchMode("minibar")}
                    className={`rounded-lg px-3 py-1.5 ${
                      state.settings.display_mode === "minibar"
                        ? "bg-cyan-500/25 text-cyan-200"
                        : "text-slate-400"
                    }`}
                  >
                    迷你置顶条
                  </button>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-white">挂件背景不透明度</span>
                  <span className="font-mono text-xs text-cyan-300">
                    {Math.round(state.settings.widget_opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={0.98}
                  step={0.02}
                  value={state.settings.widget_opacity}
                  onChange={(e) =>
                    void actions.updateSettings({
                      widget_opacity: parseFloat(e.target.value),
                    })
                  }
                  className="mt-2 w-full accent-cyan-400"
                />
              </div>

              <div className="border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-white">低额度系统通知阈值</span>
                  <span className="font-mono text-xs text-amber-300">
                    ≤ {Math.round(state.settings.low_quota_threshold_pct)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={50}
                  step={5}
                  value={state.settings.low_quota_threshold_pct}
                  onChange={(e) =>
                    void actions.updateSettings({
                      low_quota_threshold_pct: parseFloat(e.target.value),
                    })
                  }
                  className="mt-2 w-full accent-amber-400"
                />
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-4">
                <div>
                  <p className="font-medium text-white">挂件防误触锁定（鼠标穿透）</p>
                  <p className="text-xs text-slate-400">
                    锁定后鼠标可直接穿过挂件点击桌面图标，可在此或系统托盘解锁
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void actions.toggleLock(!state.settings.widget_locked)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium ${
                    state.settings.widget_locked
                      ? "bg-amber-500/25 text-amber-200 border border-amber-400/30"
                      : "bg-white/5 text-slate-300 border border-white/10"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  {state.settings.widget_locked ? "已锁定（点击解锁）" : "未锁定"}
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-4">
                <div>
                  <p className="font-medium text-white">Windows 开机自动启动</p>
                  <p className="text-xs text-slate-400">
                    登录 Windows 后自动恢复桌面挂件与本地同步桥
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void actions.updateSettings({
                      autostart_enabled: !state.settings.autostart_enabled,
                    })
                  }
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium ${
                    state.settings.autostart_enabled
                      ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/30"
                      : "bg-white/5 text-slate-300 border border-white/10"
                  }`}
                >
                  {state.settings.autostart_enabled ? "已开启" : "未开启"}
                </button>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => void actions.repinBottom()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs text-slate-200 hover:bg-white/10"
                >
                  <Monitor className="h-3.5 w-3.5" />
                  重置挂件到桌面底层
                </button>
                <button
                  type="button"
                  onClick={() => void actions.sendTestNotification()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-cyan-500/15 px-3.5 py-2 text-xs text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Bell className="h-3.5 w-3.5" />
                  发送测试桌面通知
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
