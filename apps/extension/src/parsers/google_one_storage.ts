import type { SiteParser } from "./types";
import { isLoginOrChallengePage, toTerabytes } from "./utils";

function extractBreakdown(compact: string): string | null {
  const drive = compact.match(/Google\s*(?:Drive|云端硬盘)\s*(\d+(?:\.\d+)?\s*(?:TB|GB|MB))/i);
  const gmail = compact.match(/Gmail\s*(\d+(?:\.\d+)?\s*(?:TB|GB|MB))/i);
  const photos = compact.match(/Google\s*(?:Photos|相册)\s*(\d+(?:\.\d+)?\s*(?:TB|GB|MB))/i);

  const parts: string[] = [];
  if (drive) parts.push(`云端硬盘 ${drive[1]}`);
  if (gmail) parts.push(`Gmail ${gmail[1]}`);
  if (photos) parts.push(`相册 ${photos[1]}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export const googleOneStorageParser: SiteParser = {
  id: "google_one.storage",
  matchUrl: (url) => url.includes("one.google.com/storage"),
  parse: ({ url, text, mainText }) => {
    const scopeText = mainText && mainText.trim().length > 0 ? mainText : text;
    if (isLoginOrChallengePage(url, scopeText)) {
      return [
        {
          id: "google_one.storage",
          trust_level: "browser_bridge",
          status: "needs_login",
          metrics: [],
          error_message: "请先登录 Google One 账号后再同步存储容量",
        },
      ];
    }

    const compact = scopeText.replace(/\s+/g, " ");
    const breakdown = extractBreakdown(compact);

    // 1. 优先匹配中文格式："已使用 4.67 GB，共 5 TB"
    const zhUsed = compact.match(
      /已使用\s*(\d+(?:\.\d+)?)\s*(TB|GB|MB)[，,\s]*共\s*(\d+(?:\.\d+)?)\s*(TB|GB)/i
    );
    if (zhUsed) {
      const usedTb = toTerabytes(parseFloat(zhUsed[1]), zhUsed[2]);
      const totalTb = toTerabytes(parseFloat(zhUsed[3]), zhUsed[4]);
      const exactRemTb = Math.max(0, totalTb - usedTb);
      const remTb = Number(exactRemTb.toFixed(3));
      const pct = totalTb > 0 ? Number(((exactRemTb / totalTb) * 100).toFixed(1)) : null;
      return [
        {
          id: "google_one.storage",
          trust_level: "browser_bridge",
          status: "ok",
          metrics: [
            {
              label: "剩余云存储",
              remaining_pct: pct,
              remaining_value: remTb,
              total_value: Number(totalTb.toFixed(2)),
              unit: "TB",
              reset_at: null,
            },
          ],
          source_note: breakdown
            ? `已用 ${zhUsed[1]} ${zhUsed[2]}（${breakdown}）`
            : `已用 ${zhUsed[1]} ${zhUsed[2]} / ${zhUsed[3]} ${zhUsed[4]}`,
        },
      ];
    }

    // 2. 兼容英文/韩文："0.85 TB of 5 TB used" / "5 TB 중 0.85 TB 사용"
    const ofPattern = compact.match(
      /(\d+(?:\.\d+)?)\s*(TB|GB|MB)\s*(?:of|\/|중)\s*(\d+(?:\.\d+)?)\s*(TB|GB)/i
    );

    if (!ofPattern) {
      return [
        {
          id: "google_one.storage",
          trust_level: "browser_bridge",
          status: "unavailable",
          metrics: [],
          source_note: "one.google.com/storage",
          error_message: "未识别到 Google One 存储用量信息",
        },
      ];
    }

    const v1 = toTerabytes(parseFloat(ofPattern[1]), ofPattern[2]);
    const v2 = toTerabytes(parseFloat(ofPattern[3]), ofPattern[4]);
    const matchedSegment = ofPattern[0];

    if (/중/.test(matchedSegment) && v1 > v2) {
      const totalTb = v1;
      const remTb = Math.max(0, Number((totalTb - v2).toFixed(2)));
      const pct = totalTb > 0 ? Number(((remTb / totalTb) * 100).toFixed(1)) : null;
      return [
        {
          id: "google_one.storage",
          trust_level: "browser_bridge",
          status: "ok",
          metrics: [
            {
              label: "剩余云存储",
              remaining_pct: pct,
              remaining_value: remTb,
              total_value: Number(totalTb.toFixed(2)),
              unit: "TB",
              reset_at: null,
            },
          ],
          source_note: breakdown ? `已用明细：${breakdown}` : "one.google.com/storage",
        },
      ];
    }

    const totalTb = Math.max(v1, v2);
    const part = Math.min(v1, v2);
    const contextSlice = compact.slice(
      Math.max(0, (ofPattern.index ?? 0) - 20),
      (ofPattern.index ?? 0) + matchedSegment.length + 25
    );
    const firstIsRemaining = /(?:remaining|left|剩余|可用)/i.test(contextSlice);

    const remTb = firstIsRemaining
      ? Number(part.toFixed(2))
      : Math.max(0, Number((totalTb - part).toFixed(2)));
    const pct = totalTb > 0 ? Number(((remTb / totalTb) * 100).toFixed(1)) : null;

    return [
      {
        id: "google_one.storage",
        trust_level: "browser_bridge",
        status: "ok",
        metrics: [
          {
            label: "剩余云存储",
            remaining_pct: pct,
            remaining_value: remTb,
            total_value: Number(totalTb.toFixed(2)),
            unit: "TB",
            reset_at: null,
          },
        ],
        source_note: breakdown ? `已用明细：${breakdown}` : "one.google.com/storage",
      },
    ];
  },
};
