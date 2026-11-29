import type { IngestItem } from "../shared/types";

export interface ParseInput {
  url: string;
  text: string;
  /** 优先主内容区文本（用于跳过 Gemini 侧栏历史聊天记录等干扰） */
  mainText?: string;
  nowMs?: number;
}

export interface SiteParser {
  id: string;
  matchUrl: (url: string) => boolean;
  parse: (input: ParseInput) => IngestItem[];
}
