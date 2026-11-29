import { loadSettings, saveSettings, SYNC_TARGETS } from "../shared/storage";
import type { SyncLogEntry } from "../shared/types";

const healthBadge = document.getElementById("health-badge")!;
const tokenInput = document.getElementById("token-input") as HTMLInputElement;
const saveTokenBtn = document.getElementById("save-token-btn") as HTMLButtonElement;
const targetList = document.getElementById("target-list")!;
const syncAllBtn = document.getElementById("sync-all-btn") as HTMLButtonElement;
const copyDiagBtn = document.getElementById("copy-diag-btn") as HTMLButtonElement;
const logList = document.getElementById("log-list")!;

function renderLogs(logs: SyncLogEntry[]) {
  if (!logs || logs.length === 0) {
    logList.textContent = "尚未执行一键同步。";
    return;
  }
  logList.innerHTML = "";
  for (const item of logs) {
    const row = document.createElement("div");
    row.className = "log-item";

    const name = document.createElement("span");
    name.textContent = item.label;

    const status = document.createElement("span");
    status.textContent = item.summary;
    status.className =
      item.status === "ok" || item.status === "active_only"
        ? "good"
        : item.status === "needs_login"
          ? "warn"
          : "err";

    row.append(name, status);
    logList.appendChild(row);
  }
}

async function checkBridgeHealth(bridgeUrl: string) {
  try {
    const resp = await fetch(`${bridgeUrl}/api/health`);
    if (resp.ok) {
      healthBadge.innerHTML = `<span class="status-dot ok"></span>桌面端在线`;
      return;
    }
  } catch {
    // 桌面端未启动
  }
  healthBadge.innerHTML = `<span class="status-dot bad"></span>桌面端离线`;
}

async function init() {
  const settings = await loadSettings();
  tokenInput.value = settings.bridgeToken;
  renderLogs(settings.lastLogs);
  void checkBridgeHealth(settings.bridgeUrl);

  targetList.innerHTML = "";
  for (const target of SYNC_TARGETS) {
    const label = document.createElement("label");
    label.className = "chk";

    const chk = document.createElement("input");
    chk.type = "checkbox";
    chk.checked = settings.enabledTargets.includes(target.id);
    chk.addEventListener("change", async () => {
      const cur = await loadSettings();
      const set = new Set(cur.enabledTargets);
      if (chk.checked) set.add(target.id);
      else set.delete(target.id);
      await saveSettings({ enabledTargets: Array.from(set) });
    });

    const txt = document.createElement("span");
    txt.textContent = target.label;

    label.append(chk, txt);
    targetList.appendChild(label);
  }
}

saveTokenBtn.addEventListener("click", async () => {
  await saveSettings({ bridgeToken: tokenInput.value.trim() });
  saveTokenBtn.textContent = "已保存";
  setTimeout(() => {
    saveTokenBtn.textContent = "保存配置";
  }, 1500);
});

syncAllBtn.addEventListener("click", async () => {
  // 自动保存当前输入框内的 Token
  await saveSettings({ bridgeToken: tokenInput.value.trim() });
  syncAllBtn.disabled = true;
  syncAllBtn.textContent = "正在后台逐页安全同步（约 15 秒）...";

  try {
    const res = (await chrome.runtime.sendMessage({
      type: "RUN_ONE_CLICK_SYNC",
    })) as { ok: boolean; error?: string; logs: SyncLogEntry[] };

    renderLogs(res.logs || []);
    if (!res.ok && res.error) {
      const errRow = document.createElement("div");
      errRow.className = "err";
      errRow.style.marginTop = "6px";
      errRow.textContent = `推送失败：${res.error}`;
      logList.prepend(errRow);
    }
  } finally {
    syncAllBtn.disabled = false;
    syncAllBtn.textContent = "一键同步已选权益";
  }
});

copyDiagBtn.addEventListener("click", async () => {
  const settings = await loadSettings();
  await navigator.clipboard.writeText(
    settings.lastDiagnostic || "暂无脱敏诊断数据，请先执行一次同步。"
  );
  copyDiagBtn.textContent = "已复制";
  setTimeout(() => {
    copyDiagBtn.textContent = "复制脱敏诊断";
  }, 1500);
});

void init();
