import { parsePageByUrl } from "../parsers/registry";
import { sanitizeDiagnosticText } from "../parsers/utils";
import { extractPageSnapshot } from "../shared/dom_extract";

let lastSentAt = 0;

function buildSnapshotPayload() {
  const url = window.location.href;
  const snap = extractPageSnapshot();
  const mainWithProgress = [snap.mainText, ...snap.progressLines]
    .filter(Boolean)
    .join("\n");
  const combined = [snap.fullText, ...snap.progressLines]
    .filter(Boolean)
    .join("\n");

  return {
    items: parsePageByUrl({
      url,
      text: combined,
      mainText: mainWithProgress || undefined,
    }),
    diagnostic: sanitizeDiagnosticText(
      url,
      snap.fullText,
      snap.mainText,
      snap.progressLines
    ),
  };
}

function sendPassiveIfReady(onlyQuantitative = false) {
  const now = Date.now();
  if (now - lastSentAt < 60_000) return;
  const { items } = buildSnapshotPayload();
  if (items.length === 0) return;
  if (onlyQuantitative && !items.some((i) => i.status === "ok" && i.metrics.length > 0)) {
    return;
  }
  lastSentAt = now;
  void chrome.runtime.sendMessage({
    type: "PASSIVE_INGEST",
    items,
  });
}

// 用户平时浏览官方页时，延迟 2.5 秒做一次静默被动捕获（60 秒节流）
window.setTimeout(() => {
  sendPassiveIfReady(false);
}, 2500);

// 在 Colab / Flow 页面上，用户点击资源弹窗或进入项目后，监听 DOM 变化并防抖捕获真实数值
const host = window.location.hostname;
if (host.includes("colab.research.google.com") || host.includes("flow.google.com")) {
  let debounceTimer: number | undefined;
  const observer = new MutationObserver(() => {
    if (debounceTimer !== undefined) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      sendPassiveIfReady(true);
    }, 2000);
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "EXTRACT_NOW") {
    sendResponse(buildSnapshotPayload());
  }
  return false;
});
