import type { QuotaMetric } from "../shared/types";
import type { SiteParser } from "./types";
import {
  extractRemainingPct,
  extractResetIso,
  isLoginOrChallengePage,
} from "./utils";

export const notebooklmParser: SiteParser = {
  id: "notebooklm.usage",
  matchUrl: (url) =>
    url.includes("notebook.google.com") || url.includes("notebooklm.google.com"),
  parse: ({ url, text, nowMs = Date.now() }) => {
    if (isLoginOrChallengePage(url, text)) {
      return [
        {
          id: "notebooklm.usage",
          trust_level: "browser_bridge",
          status: "needs_login",
          metrics: [],
          error_message: "请先在 Chrome 登录 Gemini Notebook / NotebookLM",
        },
      ];
    }

    const lines = text
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const metrics: QuotaMetric[] = [];

    for (const line of lines) {
      if (/(?:usage|quota|limit|remaining|audio|笔记本|额度|剩余|사용량|남음)/i.test(line)) {
        const pct = extractRemainingPct(line);
        if (pct !== null) {
          metrics.push({
            label: "会话/周期余量",
            remaining_pct: pct,
            remaining_value: pct,
            total_value: 100,
            unit: "%",
            reset_at: extractResetIso(line, nowMs),
          });
          break;
        }
      }
    }

    if (metrics.length > 0) {
      return [
        {
          id: "notebooklm.usage",
          trust_level: "browser_bridge",
          status: "ok",
          metrics,
          source_note: "notebook.google.com",
        },
      ];
    }

    // NotebookLM 主界面有时仅展示 Pro 徽章而不展示百分比条，此时诚实标注为已激活
    if (/(?:Plus|Pro|Notebook|笔记本|노트북)/i.test(text)) {
      return [
        {
          id: "notebooklm.usage",
          trust_level: "entitlement",
          status: "active_only",
          metrics: [],
          source_note: "已登录 NotebookLM，当前页面未显示具体百分比余量",
        },
      ];
    }

    return [
      {
        id: "notebooklm.usage",
        trust_level: "browser_bridge",
        status: "unavailable",
        metrics: [],
        source_note: "notebook.google.com",
      },
    ];
  },
};
