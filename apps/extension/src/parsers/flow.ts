import type { IngestItem } from "../shared/types";
import type { SiteParser } from "./types";
import {
  extractResetIso,
  isLoginOrChallengePage,
  stripPricingOffers,
} from "./utils";

export const flowParser: SiteParser = {
  id: "flow.credits",
  matchUrl: (url) =>
    url.includes("flow.google.com") || url.includes("labs.google/fx/tools/flow"),
  parse: ({ url, text, mainText, nowMs = Date.now() }) => {
    const scopeText = mainText && mainText.trim().length > 0 ? mainText : text;
    if (isLoginOrChallengePage(url, scopeText)) {
      return [
        {
          id: "flow.credits",
          trust_level: "browser_bridge",
          status: "needs_login",
          metrics: [],
          error_message: "请先在 Chrome 登录 Google Flow",
        },
      ];
    }

    const compact = stripPricingOffers(scopeText).replace(/\s+/g, " ");
    let remaining: number | null = null;
    let total: number | null = null;

    const ratio = compact.match(
      /([\d,]+)\s*\/\s*([\d,]+)\s*(?:Flow\s*)?(?:credits?|AI\s*点数|点数|抵用金|积分|크레딧)/i
    );
    if (ratio) {
      remaining = parseFloat(ratio[1].replace(/,/g, ""));
      total = parseFloat(ratio[2].replace(/,/g, ""));
    } else {
      const single =
        compact.match(
          /([\d,]+)\s*(?:Flow\s*)?(?:credits?|AI\s*点数|点数|抵用金|积分|크레딧)\s*(?:remaining|left|available|可用|剩余|남음)?/i
        ) ||
        compact.match(
          /(?:credits?|AI\s*点数|点数|抵用金|积分|크레딧)[^0-9]{0,15}([\d,]+)/i
        );
      if (single) {
        remaining = parseFloat(single[1].replace(/,/g, ""));
      }
    }

    const results: IngestItem[] = [];
    const sourceLabel = url.includes("flow.google.com")
      ? "flow.google.com"
      : "labs.google/fx/tools/flow";

    if (remaining !== null && !Number.isNaN(remaining)) {
      const pct =
        total && total > 0
          ? Number(Math.max(0, Math.min(100, (remaining / total) * 100)).toFixed(1))
          : null;
      results.push({
        id: "flow.credits",
        trust_level: "browser_bridge",
        status: "ok",
        metrics: [
          {
            label: "Flow Credits",
            remaining_pct: pct,
            remaining_value: remaining,
            total_value: total,
            unit: "Credits",
            reset_at: extractResetIso(compact, nowMs),
          },
        ],
        source_note: sourceLabel,
      });
    } else if (/(?:Google\s*Flow|PRO|Omni)/i.test(scopeText)) {
      results.push({
        id: "flow.credits",
        trust_level: "entitlement",
        status: "active_only",
        metrics: [],
        source_note: "已确认 Google Flow PRO（进入新建/编辑项目时可自动捕获点数余额）",
      });
    } else {
      results.push({
        id: "flow.credits",
        trust_level: "browser_bridge",
        status: "unavailable",
        metrics: [],
        source_note: sourceLabel,
        error_message: "已访问 Flow 页面，但暂未识别到积分余额数字",
      });
    }

    if (/Flow\s*Music/i.test(scopeText)) {
      results.push({
        id: "flow.music",
        trust_level: "entitlement",
        status: "active_only",
        metrics: [],
        source_note: "已在 flow.google.com 识别到 Flow Music 入口",
      });
    }

    return results;
  },
};
