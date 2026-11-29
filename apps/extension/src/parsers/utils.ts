/** 检测当前页面是否已被重定向至 Google 登录或人机验证页 */
export function isLoginOrChallengePage(url: string, text: string): boolean {
  const lowerUrl = url.toLowerCase();
  if (
    lowerUrl.includes("accounts.google.com") ||
    lowerUrl.includes("/signin") ||
    lowerUrl.includes("servicelogin")
  ) {
    return true;
  }
  const normalized = text.trim();
  if (normalized.length < 40) return false;
  return (
    /(?:Sign in\s+to continue|Use your Google Account|登录以继续|使用您的 Google 账号|계정에 로그인)/i.test(
      normalized
    ) && !/(?:storage|credits|usage|剩余|额度|限额|点数|存储空间|용량|크레딧)/i.test(normalized)
  );
}

/** 剥离带货币符号的价格片段，防止把 "2,500 抵用金 ₩36,000" 误识别为余额 */
export function stripPricingOffers(text: string): string {
  return text
    .split(/\n+/)
    .filter((line) => !/(?:[₩$¥€£]|KRW|USD)\s*[\d,]+/i.test(line))
    .join("\n")
    .replace(/[\d,]+\s*(?:抵用金|AI\s*点数|credits?|크레딧)\s*(?:[₩$¥€£]|KRW|USD)[\d,.]+/gi, " ");
}

/** 根据文本片段提取多语言剩余百分比（支持 PROGRESSBAR 辅助行及“已使用 X%”自动反算） */
export function extractRemainingPct(line: string): number | null {
  const pbMatch = line.match(
    /\[PROGRESSBAR[^\]]*value=([\d.]+)\s+max=([\d.]+)[^\]]*\]/i
  );
  if (pbMatch) {
    const val = parseFloat(pbMatch[1]);
    const max = parseFloat(pbMatch[2]);
    if (!Number.isNaN(val) && !Number.isNaN(max) && max > 0) {
      const ratioPct = Math.max(0, Math.min(100, (val / max) * 100));
      if (/(?:used|已用|已使用|사용됨|사용량)/i.test(line) && !/(?:remaining|left|剩余|남음)/i.test(line)) {
        return Number((100 - ratioPct).toFixed(1));
      }
      return Number(ratioPct.toFixed(1));
    }
  }

  const pctMatch = line.match(/(\d+(?:\.\d+)?)\s*%/);
  if (!pctMatch) return null;
  const num = parseFloat(pctMatch[1]);
  if (Number.isNaN(num)) return null;
  const clamped = Math.max(0, Math.min(100, num));

  if (/(?:used|已用|已使用|사용됨|사용량)/i.test(line) && !/(?:remaining|left|剩余|남음)/i.test(line)) {
    return Number((100 - clamped).toFixed(1));
  }
  return Number(clamped.toFixed(1));
}

/** 从文本中提取绝对重置时间或相对倒计时，并转为 ISO 字符串 */
export function extractResetIso(line: string, nowMs = Date.now()): string | null {
  const nowDate = new Date(nowMs);

  // 1. 绝对月日 + 时分格式，如 "重置时间：12月2日17:17"
  const mdTime = line.match(
    /(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*(\d{1,2}):(\d{2})/
  );
  if (mdTime) {
    const month = parseInt(mdTime[1], 10) - 1;
    const day = parseInt(mdTime[2], 10);
    const hour = parseInt(mdTime[3], 10);
    const min = parseInt(mdTime[4], 10);
    const target = new Date(nowDate.getFullYear(), month, day, hour, min, 0, 0);
    if (target.getTime() < nowMs - 24 * 3600_000) {
      target.setFullYear(nowDate.getFullYear() + 1);
    }
    return target.toISOString();
  }

  // 2. 绝对当日时分格式，如 "重置时间：20:17"
  if (/(?:重置|恢复|reset|리셋|재설정)/i.test(line)) {
    const hm = line.match(/(\d{1,2}):(\d{2})/);
    if (hm) {
      const hour = parseInt(hm[1], 10);
      const min = parseInt(hm[2], 10);
      if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
        const target = new Date(
          nowDate.getFullYear(),
          nowDate.getMonth(),
          nowDate.getDate(),
          hour,
          min,
          0,
          0
        );
        if (target.getTime() <= nowMs) {
          target.setDate(target.getDate() + 1);
        }
        return target.toISOString();
      }
    }
  }

  // 3. 相对时长格式，如 "2小时 15分钟后重置"、"3天 12小时"
  const daysMatch = line.match(/(\d+)\s*(?:d|days?|天|일)/i);
  const hoursMatch = line.match(/(\d+)\s*(?:h|hr|hrs|hours?|小时|시간)/i);
  const minsMatch = line.match(/(\d+)\s*(?:m|min|mins|minutes?|分钟|分|분)/i);

  const days = daysMatch ? parseInt(daysMatch[1], 10) : 0;
  const hours = hoursMatch ? parseInt(hoursMatch[1], 10) : 0;
  const mins = minsMatch ? parseInt(minsMatch[1], 10) : 0;

  const totalMs = ((days * 24 + hours) * 60 + mins) * 60_000;
  if (totalMs <= 0) return null;
  return new Date(nowMs + totalMs).toISOString();
}

/** 统一换算存储容量到 TB（输入可以是 MB、GB 或 TB） */
export function toTerabytes(value: number, unit: string): number {
  const u = unit.toUpperCase();
  if (u === "TB") return value;
  if (u === "GB") return value / 1024;
  if (u === "MB") return value / (1024 * 1024);
  return value;
}

/** 生成脱敏诊断文本：优先主内容区 + 进度条 + 高价值数值关键词行，屏蔽邮箱与侧栏聊天标题 */
export function sanitizeDiagnosticText(
  url: string,
  text: string,
  mainText = "",
  progressLines: string[] = []
): string {
  const redact = (raw: string) =>
    raw
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[邮箱已脱敏]")
      .trim();

  const safeUrl = url.split("?")[0];
  const primary = redact(mainText || text);
  const keywordLines = redact(text)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) =>
      /(?:%|用量|限额|重置|恢复|点数|抵用金|计算单元|存储|福利|PRO|credits?|usage|limit|reset|compute|units?|TB|GB)/i.test(
        l
      )
    )
    .slice(0, 20);

  const sections: string[] = [`URL: ${safeUrl}`];
  if (mainText) {
    sections.push(`MAIN_SAMPLE: ${primary.replace(/\s+/g, " ").slice(0, 800)}`);
  } else {
    sections.push(`TEXT_SAMPLE: ${primary.replace(/\s+/g, " ").slice(0, 800)}`);
  }
  if (progressLines.length > 0) {
    sections.push(`PROGRESSBARS: ${progressLines.join(" | ").slice(0, 400)}`);
  }
  if (keywordLines.length > 0) {
    sections.push(`KEY_LINES: ${keywordLines.join(" / ").slice(0, 600)}`);
  }
  return sections.join("\n");
}
