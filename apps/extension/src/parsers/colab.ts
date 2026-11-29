import type { SiteParser } from "./types";
import { extractResetIso, isLoginOrChallengePage } from "./utils";

export const colabParser: SiteParser = {
  id: "colab.compute",
  matchUrl: (url) => url.includes("colab.research.google.com"),
  parse: ({ url, text, mainText, nowMs = Date.now() }) => {
    const scopeText = [mainText, text].filter(Boolean).join("\n");
    if (isLoginOrChallengePage(url, scopeText)) {
      return [
        {
          id: "colab.compute",
          trust_level: "browser_bridge",
          status: "needs_login",
          metrics: [],
          error_message: "请先在 Chrome 登录 Google Colab",
        },
      ];
    }

    const compact = scopeText.replace(/\s+/g, " ");
    let remaining: number | null = null;
    let total: number | null = 200;

    const ratio = compact.match(
      /(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*(?:compute\s*units?|CU|计算单元|컴퓨팅\s*단위)/i
    );
    if (ratio) {
      remaining = parseFloat(ratio[1]);
      total = parseFloat(ratio[2]);
    } else {
      const single =
        compact.match(
          /(\d+(?:\.\d+)?)\s*(?:compute\s*units?|CU|计算单元|컴퓨팅\s*단위)\s*(?:available|remaining|left|可用|剩余|남음)/i
        ) ||
        compact.match(
          /(?:available|remaining|可用|剩余|잔여|compute\s*units?|计算单元)[^0-9]{0,24}(\d+(?:\.\d+)?)/i
        );
      if (single) {
        remaining = parseFloat(single[1]);
      }
    }

    if (remaining === null || Number.isNaN(remaining)) {
      return [
        {
          id: "colab.compute",
          trust_level: "entitlement",
          status: "active_only",
          metrics: [],
          source_note:
            "Colab 主页默认折叠计算单元（打开任意 Notebook 点击右上角「查看资源」即可自动捕获具体 CU）",
        },
      ];
    }

    const pct =
      total && total > 0
        ? Number(Math.max(0, Math.min(100, (remaining / total) * 100)).toFixed(1))
        : null;

    return [
      {
        id: "colab.compute",
        trust_level: "browser_bridge",
        status: "ok",
        metrics: [
          {
            label: "计算单元 (CU)",
            remaining_pct: pct,
            remaining_value: remaining,
            total_value: total,
            unit: "CU",
            reset_at: extractResetIso(compact, nowMs),
          },
        ],
        source_note: "colab.research.google.com",
      },
    ];
  },
};
