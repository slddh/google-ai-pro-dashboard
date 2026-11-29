import type { IngestItem } from "../shared/types";
import { aiCreditsParser } from "./ai_credits";
import { colabParser } from "./colab";
import { flowParser } from "./flow";
import { geminiUsageParser } from "./gemini_usage";
import { googleOneBenefitsParser } from "./google_one_benefits";
import { googleOneStorageParser } from "./google_one_storage";
import { notebooklmParser } from "./notebooklm";
import type { ParseInput, SiteParser } from "./types";

const PARSERS: SiteParser[] = [
  geminiUsageParser,
  aiCreditsParser,
  googleOneStorageParser,
  googleOneBenefitsParser,
  notebooklmParser,
  colabParser,
  flowParser,
];

/** 按页面 URL 分发给匹配的站点解析器执行只读提取 */
export function parsePageByUrl(input: ParseInput): IngestItem[] {
  const matched = PARSERS.filter((p) => p.matchUrl(input.url));
  const items: IngestItem[] = [];
  for (const parser of matched) {
    items.push(...parser.parse(input));
  }
  return items;
}
