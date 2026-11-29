import { parsePageByUrl } from "../parsers/registry";
import { isLoginOrChallengePage, sanitizeDiagnosticText } from "../parsers/utils";
import {
  extractPageSnapshot,
  type ExtractedPageSnapshot,
} from "../shared/dom_extract";
import { loadSettings, saveSettings, SYNC_TARGETS } from "../shared/storage";
import type { IngestItem, SyncLogEntry } from "../shared/types";

async function postToBridge(
  bridgeUrl: string,
  token: string,
  items: IngestItem[]
): Promise<{ ok: boolean; error?: string }> {
  if (!token) {
    return { ok: false, error: "请先在扩展弹窗填入配对 Token" };
  }
  if (items.length === 0) {
    return { ok: true };
  }
  try {
    const resp = await fetch(`${bridgeUrl}/api/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Bridge-Token": token,
      },
      body: JSON.stringify({
        source: "chrome_bridge_extension",
        items,
      }),
    });
    if (!resp.ok) {
      const txt = await resp.text();
      return { ok: false, error: `HTTP ${resp.status}: ${txt}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `无法连接本地桌面端 (${String(err)})` };
  }
}

async function waitForTabReady(
  tabId: number,
  renderWaitMs: number,
  timeoutMs = 14_000
): Promise<void> {
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      chrome.tabs.onUpdated.removeListener(listener);
      clearTimeout(timer);
      resolve();
    };
    const listener = (
      updatedId: number,
      changeInfo: chrome.tabs.TabChangeInfo
    ) => {
      if (updatedId === tabId && changeInfo.status === "complete") {
        setTimeout(finish, renderWaitMs);
      }
    };
    const timer = setTimeout(finish, timeoutMs);
    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function syncSingleTarget(
  targetId: string,
  url: string,
  label: string
): Promise<{
  items: IngestItem[];
  log: SyncLogEntry;
  diagnostic: string;
}> {
  let tabId: number | undefined;
  try {
    const tab = await chrome.tabs.create({ url, active: false });
    tabId = tab.id;
    if (!tabId) {
      throw new Error("创建后台标签页失败");
    }

    const renderWaitMs = targetId === "colab.compute" ? 3500 : 2500;
    await waitForTabReady(tabId, renderWaitMs);
    const currentTab = await chrome.tabs.get(tabId);
    const finalUrl = currentTab.url || url;

    // 注入自包含深度提取函数：穿透 Shadow DOM、优先主内容区、采集 progressbar ARIA
    const execRes = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractPageSnapshot,
    });
    const snap: ExtractedPageSnapshot = (execRes[0]
      ?.result as ExtractedPageSnapshot | undefined) ?? {
      mainText: "",
      fullText: "",
      progressLines: [],
    };

    const mainWithProgress = [snap.mainText, ...snap.progressLines]
      .filter(Boolean)
      .join("\n");
    const combinedText = [snap.fullText, ...snap.progressLines]
      .filter(Boolean)
      .join("\n");

    const isLoginRedirect = isLoginOrChallengePage(finalUrl, combinedText);
    const items: IngestItem[] = isLoginRedirect
      ? [
          {
            id:
              targetId === "google_one.benefits"
                ? "workspace.gemini_gmail"
                : targetId,
            trust_level:
              targetId === "google_one.benefits"
                ? "entitlement"
                : "browser_bridge",
            status: "needs_login",
            metrics: [],
            error_message: `请先在 Chrome 登录 ${label}`,
          },
        ]
      : parsePageByUrl({
          url: finalUrl,
          text: combinedText,
          mainText: mainWithProgress || undefined,
        });

    const diagnostic = sanitizeDiagnosticText(
      finalUrl,
      snap.fullText,
      snap.mainText,
      snap.progressLines
    );

    const first = items[0];
    const summary =
      items.length === 0
        ? "未匹配到数据"
        : first.status === "needs_login"
          ? "需先登录"
          : first.status === "ok"
            ? `已提取 ${first.metrics.length} 项指标`
            : first.status === "active_only"
              ? `已确认 ${items.length} 项权益状态`
              : first.error_message || "暂未提取到数值";

    return {
      items,
      log: {
        targetId,
        label,
        status: first?.status ?? "unavailable",
        summary,
        at: new Date().toISOString(),
      },
      diagnostic,
    };
  } catch (err) {
    return {
      items: [],
      log: {
        targetId,
        label,
        status: "error",
        summary: String(err),
        at: new Date().toISOString(),
      },
      diagnostic: `URL: ${url}\nERROR: ${String(err)}`,
    };
  } finally {
    if (tabId !== undefined) {
      await chrome.tabs.remove(tabId).catch(() => {});
    }
  }
}

async function runOneClickSync() {
  const settings = await loadSettings();
  if (!settings.bridgeToken) {
    return {
      ok: false,
      error: "请先填写并保存 X-Bridge-Token",
      logs: [] as SyncLogEntry[],
    };
  }

  const targets = SYNC_TARGETS.filter((t) =>
    settings.enabledTargets.includes(t.id)
  );
  const allItems: IngestItem[] = [];
  const logs: SyncLogEntry[] = [];
  const diags: string[] = [];

  for (const target of targets) {
    const res = await syncSingleTarget(target.id, target.url, target.label);
    allItems.push(...res.items);
    logs.push(res.log);
    diags.push(`=== ${target.label} ===\n${res.diagnostic}`);
  }

  const pushRes = await postToBridge(
    settings.bridgeUrl,
    settings.bridgeToken,
    allItems
  );

  await saveSettings({
    lastLogs: logs,
    lastDiagnostic: diags.join("\n\n"),
  });

  return {
    ok: pushRes.ok,
    error: pushRes.error,
    logs,
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "PASSIVE_INGEST" && Array.isArray(message.items)) {
    void loadSettings().then((settings) =>
      postToBridge(settings.bridgeUrl, settings.bridgeToken, message.items)
    );
    return false;
  }

  if (message?.type === "RUN_ONE_CLICK_SYNC") {
    void runOneClickSync().then((res) => sendResponse(res));
    return true;
  }

  return false;
});
