import type { IngestItem } from "../shared/types";
import type { SiteParser } from "./types";
import { isLoginOrChallengePage } from "./utils";

const ENTITLEMENT_KEYWORDS: Array<{ id: string; pattern: RegExp }> = [
  {
    id: "workspace.gemini_gmail",
    pattern: /Gemini\s+in\s+Gmail|在\s*Gmail[、,\s]*Google\s*文档.*Gemini|Gmail.*Gemini/i,
  },
  {
    id: "workspace.gemini_docs_sheets",
    pattern: /Gemini\s+in\s+(?:Docs|Sheets)|在\s*Gmail[、,\s]*Google\s*文档.*Gemini|Docs.*Gemini/i,
  },
  { id: "chrome.gemini", pattern: /Gemini\s+in\s+Chrome|Chrome\s*中的\s*Gemini/i },
  { id: "workspace.vids", pattern: /Google\s+Vids/i },
  { id: "photos.ai", pattern: /Google\s+(?:Photos|相册)|Magic\s+Editor|魔法编辑/i },
  {
    id: "google.health_home",
    pattern: /Health\s+Premium|Home\s+Premium|Fitbit|Nest\s+Aware/i,
  },
  { id: "youtube.premium_lite", pattern: /YouTube\s+Premium/i },
  { id: "google.developer_program", pattern: /Developer\s+Program|开发者计划/i },
  {
    id: "google_cloud.credits",
    pattern: /Google\s+Cloud.*(?:credit|抵扣)|\$10.*Cloud/i,
  },
  {
    id: "gemini.deep_research",
    pattern: /使用\s*Gemini.*Google\s*AI|Deep\s*Research|Google\s*旗下最强大的\s*AI\s*模型/i,
  },
  {
    id: "gemini.nano_banana",
    pattern: /使用\s*Gemini.*Google\s*AI|Nano\s*Banana|Google\s*旗下最强大的\s*AI\s*模型/i,
  },
  {
    id: "gemini.veo",
    pattern: /使用\s*Gemini.*Google\s*AI|Google\s*Flow|Veo|Google\s*旗下最强大的\s*AI\s*模型/i,
  },
];

export const googleOneBenefitsParser: SiteParser = {
  id: "google_one.benefits",
  matchUrl: (url) => url.includes("one.google.com/benefits"),
  parse: ({ url, text, mainText }) => {
    const scopeText = mainText && mainText.trim().length > 0 ? mainText : text;
    if (isLoginOrChallengePage(url, scopeText)) {
      return [
        {
          id: "workspace.gemini_gmail",
          trust_level: "entitlement",
          status: "needs_login",
          metrics: [],
          error_message: "请先登录 Google One 查看会员权益页",
        },
      ];
    }

    const results: IngestItem[] = [];
    for (const entry of ENTITLEMENT_KEYWORDS) {
      if (entry.pattern.test(scopeText)) {
        results.push({
          id: entry.id,
          trust_level: "entitlement",
          status: "active_only",
          metrics: [],
          source_note: "已在 one.google.com/benefits 识别到权益福利",
        });
      }
    }
    return results;
  },
};
