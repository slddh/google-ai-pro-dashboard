import type { QuotaMetric } from "../shared/types";
import type { SiteParser } from "./types";
import {
  extractRemainingPct,
  extractResetIso,
  isLoginOrChallengePage,
} from "./utils";

export const geminiUsageParser: SiteParser = {
  id: "gemini.web",
  matchUrl: (url) => url.includes("gemini.google.com/usage"),
  parse: ({ url, text, mainText, nowMs = Date.now() }) => {
    const rawScope = mainText && mainText.trim().length > 0 ? mainText : text;
    if (isLoginOrChallengePage(url, rawScope)) {
      return [
        {
          id: "gemini.web",
          trust_level: "browser_bridge",
          status: "needs_login",
          metrics: [],
          error_message: "请先在 Chrome 登录 Gemini 账号后再同步",
        },
      ];
    }

    const allLines = rawScope
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    // 若页面主容器里仍包含左侧导航历史对话，从“用量限额 / 当前用量 / Usage limits”开始截取
    const anchorIdx = allLines.findIndex((l) =>
      /^(?:用量限额|当前用量|Usage\s*limits|Current\s*usage|사용량\s*한도)$/i.test(l)
    );
    const lines = anchorIdx >= 0 ? allLines.slice(anchorIdx) : allLines;
    const metrics: QuotaMetric[] = [];

    const findWindow = (label: string, pattern: RegExp) => {
      for (let i = 0; i < lines.length; i++) {
        if (!pattern.test(lines[i])) continue;
        // 在标题之后的 4 行内分别独立查找百分比与重置时间（兼容先后顺序互换）
        const bodyLines = lines.slice(i + 1, i + 5);
        const pctLine =
          bodyLines.find((l) => extractRemainingPct(l) !== null) ?? lines[i];
        const pct = extractRemainingPct(pctLine);
        if (pct !== null) {
          const resetLine =
            bodyLines.find((l) =>
              /(?:reset|重置|恢复|刷新|리셋|재설정)/i.test(l)
            ) ?? bodyLines.join(" ");
          metrics.push({
            label,
            remaining_pct: pct,
            remaining_value: pct,
            total_value: 100,
            unit: "%",
            reset_at: extractResetIso(resetLine, nowMs),
          });
          return;
        }
      }
    };

    findWindow(
      "当前用量",
      /(?:当前用量|current\s*usage|현재\s*사용량|5\s*(?:hours?|h|小时|시간)|session|会话|세션)/i
    );
    findWindow(
      "每周限额",
      /(?:每周限额|每周额度|weekly\s*(?:limit|usage)?|每周|주간)/i
    );

    // 兜底：若页面展示单一进度条或单个限额百分比
    if (metrics.length === 0) {
      for (const line of lines) {
        if (
          /(?:PROGRESSBAR|remaining|left|usage|used|剩余|已使用|已用|额度|限额|남음|사용량)/i.test(
            line
          )
        ) {
          const pct = extractRemainingPct(line);
          if (pct !== null) {
            metrics.push({
              label: "当前额度",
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
    }

    return [
      {
        id: "gemini.web",
        trust_level: "browser_bridge",
        status: metrics.length > 0 ? "ok" : "unavailable",
        metrics,
        source_note: "gemini.google.com/usage",
        error_message:
          metrics.length === 0
            ? "未在主内容区识别到额度百分比（可能该账号当前未展示独立限额页）"
            : undefined,
      },
    ];
  },
};
