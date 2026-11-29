import type { SiteParser } from "./types";
import {
  extractResetIso,
  isLoginOrChallengePage,
  stripPricingOffers,
} from "./utils";

export const aiCreditsParser: SiteParser = {
  id: "google_one.credits",
  matchUrl: (url) => url.includes("one.google.com/ai/credits"),
  parse: ({ url, text, mainText, nowMs = Date.now() }) => {
    const scopeText = mainText && mainText.trim().length > 0 ? mainText : text;
    if (isLoginOrChallengePage(url, scopeText)) {
      return [
        {
          id: "google_one.credits",
          trust_level: "browser_bridge",
          status: "needs_login",
          metrics: [],
          error_message: "请先登录 Google One 账号后再同步 AI Credits",
        },
      ];
    }

    // 先剔除“2,500 抵用金 ₩36,000”等加购套餐价格，避免误读为账户余额
    const cleaned = stripPricingOffers(scopeText).replace(/\s+/g, " ");
    let remaining: number | null = null;
    let total: number | null = null;

    const ratioMatch = cleaned.match(
      /([\d,]+)\s*\/\s*([\d,]+)\s*(?:AI\s*)?(?:credits?|点数|抵用金|积分|크레딧)/i
    );
    if (ratioMatch) {
      remaining = parseFloat(ratioMatch[1].replace(/,/g, ""));
      total = parseFloat(ratioMatch[2].replace(/,/g, ""));
    } else {
      const singleMatch =
        cleaned.match(
          /(?:available|balance|remaining|当前|现有|可用|余额|剩余|잔여|보유)[^0-9]{0,20}([\d,]+)\s*(?:AI\s*)?(?:credits?|点数|抵用金|积分|크레딧)/i
        ) ||
        cleaned.match(
          /([\d,]+)\s*(?:AI\s*)?(?:credits?|点数|抵用金|积分|크레딧)\s*(?:available|remaining|left|可用|剩余|남음)/i
        );
      if (singleMatch) {
        remaining = parseFloat(singleMatch[1].replace(/,/g, ""));
      }
    }

    if (remaining === null || Number.isNaN(remaining)) {
      const isPurchaseCatalogPage =
        /(?:获取\s*AI\s*点数|AI\s*点数|AI\s*Credits)/i.test(scopeText);
      return [
        {
          id: "google_one.credits",
          trust_level: isPurchaseCatalogPage ? "entitlement" : "browser_bridge",
          status: isPurchaseCatalogPage ? "active_only" : "unavailable",
          metrics: [],
          source_note: isPurchaseCatalogPage
            ? "当前页面仅展示 AI 点数加购方案，未显示额外剩余点数（可能未购买加购包）"
            : "one.google.com/ai/credits",
          error_message: isPurchaseCatalogPage
            ? undefined
            : "未在页面识别到 AI Credits 数值",
        },
      ];
    }

    const pct =
      total && total > 0
        ? Number(Math.max(0, Math.min(100, (remaining / total) * 100)).toFixed(1))
        : null;

    return [
      {
        id: "google_one.credits",
        trust_level: "browser_bridge",
        status: "ok",
        metrics: [
          {
            label: "AI Credits 余额",
            remaining_pct: pct,
            remaining_value: remaining,
            total_value: total,
            unit: "Credits",
            reset_at: extractResetIso(cleaned, nowMs),
          },
        ],
        source_note: "one.google.com/ai/credits",
      },
    ];
  },
};
