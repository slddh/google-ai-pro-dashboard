import type { BridgeSettings, SyncTargetConfig } from "./types";

export const DEFAULT_BRIDGE_URL = "http://127.0.0.1:43821";

export const SYNC_TARGETS: SyncTargetConfig[] = [
  {
    id: "gemini.web",
    label: "Gemini 网页额度",
    url: "https://gemini.google.com/usage",
    defaultEnabled: true,
  },
  {
    id: "google_one.credits",
    label: "Google AI Credits",
    url: "https://one.google.com/ai/credits",
    defaultEnabled: true,
  },
  {
    id: "google_one.storage",
    label: "Google One 存储",
    url: "https://one.google.com/storage",
    defaultEnabled: true,
  },
  {
    id: "google_one.benefits",
    label: "Google One 权益页",
    url: "https://one.google.com/benefits",
    defaultEnabled: true,
  },
  {
    id: "notebooklm.usage",
    label: "Gemini Notebook",
    url: "https://notebook.google.com/",
    defaultEnabled: true,
  },
  {
    id: "colab.compute",
    label: "Colab 计算单元",
    url: "https://colab.research.google.com/",
    defaultEnabled: true,
  },
  {
    id: "flow.credits",
    label: "Google Flow 积分",
    url: "https://flow.google.com/",
    defaultEnabled: true,
  },
];

const STORAGE_KEY = "google_ai_pro_bridge_settings";

export async function loadSettings(): Promise<BridgeSettings> {
  const defaultTargets = SYNC_TARGETS.filter((t) => t.defaultEnabled).map(
    (t) => t.id
  );
  const res = await chrome.storage.local.get(STORAGE_KEY);
  const saved = (res[STORAGE_KEY] ?? {}) as Partial<BridgeSettings>;
  return {
    bridgeUrl: saved.bridgeUrl || DEFAULT_BRIDGE_URL,
    bridgeToken: saved.bridgeToken || "",
    enabledTargets: saved.enabledTargets || defaultTargets,
    lastLogs: saved.lastLogs || [],
    lastDiagnostic: saved.lastDiagnostic || "",
  };
}

export async function saveSettings(
  patch: Partial<BridgeSettings>
): Promise<BridgeSettings> {
  const current = await loadSettings();
  const next: BridgeSettings = { ...current, ...patch };
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}
