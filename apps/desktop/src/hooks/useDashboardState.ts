import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  DashboardState,
  ExternalRefreshResult,
  HistoryPoint,
  SettingsPatch,
} from "../types/quota";

/** 检测是否运行在 Tauri 桌面容器内 */
export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function useDashboardState() {
  const [state, setState] = useState<DashboardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isTauriRuntime()) {
      setError("当前不在 Tauri 桌面容器内，请使用 `npm run tauri dev` 启动。");
      setLoading(false);
      return;
    }
    try {
      const data = await invoke<DashboardState>("get_dashboard_state");
      setState(data);
      setError(null);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    if (!isTauriRuntime()) return;

    let unlisten: (() => void) | undefined;
    listen("quota-updated", () => {
      void refresh();
    }).then((fn) => {
      unlisten = fn;
    });

    // 兜底每 60 秒重新计算一次过期时间标签
    const timer = window.setInterval(() => {
      void refresh();
    }, 60_000);

    return () => {
      if (unlisten) unlisten();
      window.clearInterval(timer);
    };
  }, [refresh]);

  const actions = {
    refresh,
    updateSettings: (patch: SettingsPatch) =>
      invoke("update_settings", { patch }),
    togglePin: (benefitId: string, pinned: boolean) =>
      invoke("toggle_pin_benefit", { benefitId, pinned }),
    switchMode: (mode: "widget" | "minibar") =>
      invoke("switch_desktop_mode", { mode }),
    toggleLock: (locked: boolean) =>
      invoke("toggle_widget_lock", { locked }),
    repinBottom: () => invoke("repin_widget_bottom"),
    openDashboard: () => invoke("open_dashboard_window"),
    hideWidget: () => invoke("hide_widget_window"),
    regenerateToken: () => invoke("regenerate_bridge_token"),
    refreshExternal: () =>
      invoke<ExternalRefreshResult>("refresh_external_adapter"),
    openUrl: (url: string) => invoke("open_url", { url }),
    sendTestNotification: () => invoke("send_test_notification"),
    injectDemo: () => invoke("inject_demo_preview"),
    clearDemo: () => invoke("clear_demo_preview"),
    getHistory: (benefitId: string, days = 30) =>
      invoke<HistoryPoint[]>("get_history", { benefitId, days }),
  };

  return { state, loading, error, actions };
}
