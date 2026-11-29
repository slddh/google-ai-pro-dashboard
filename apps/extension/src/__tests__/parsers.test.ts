import { describe, expect, it } from "vitest";
import { parsePageByUrl } from "../parsers/registry";
import { sanitizeDiagnosticText } from "../parsers/utils";

describe("Google AI Pro 站点解析器契约测试", () => {
  const fixedNow = Date.parse("2026-11-29T07:00:00.000Z");

  it("解析 Gemini 网页版 5 小时和每周额度（中文/英文/进度条 ARIA）", () => {
    const res = parsePageByUrl({
      url: "https://gemini.google.com/usage",
      text: `
        历史对话标题 99% 测试干扰
        5 小时窗口
        78% 剩余
        2小时 15分钟后重置
        每周额度
        62% 剩余
        3天 12小时后重置
      `,
      mainText: `
        使用限额
        5 小时窗口
        78% 剩余
        2小时 15分钟后重置
        每周额度
        62% 剩余
        3天 12小时后重置
      `,
      nowMs: fixedNow,
    });
    expect(res).toHaveLength(1);
    expect(res[0].status).toBe("ok");
    expect(res[0].metrics).toHaveLength(2);
    expect(res[0].metrics[0].remaining_pct).toBe(78);
    expect(res[0].metrics[0].reset_at).toBe("2026-11-29T09:15:00.000Z");
    expect(res[0].metrics[1].remaining_pct).toBe(62);

    const ariaRes = parsePageByUrl({
      url: "https://gemini.google.com/usage",
      text: "侧栏对话",
      mainText: `[PROGRESSBAR label=5小时使用限额 已使用 value=22 max=100]`,
      nowMs: fixedNow,
    });
    expect(ariaRes[0].status).toBe("ok");
    expect(ariaRes[0].metrics[0].remaining_pct).toBe(78);

    // 真实实机样本：当前用量 + 每周限额（先出现重置时间、再出现已使用百分比）
    const realGemini = parsePageByUrl({
      url: "https://gemini.google.com/usage",
      text: "左侧对话干扰\n用量限额\n当前用量\n已使用 2%\n重置时间：20:17\n每周限额\n重置时间：12月2日17:17\n已使用 4%",
      mainText: `
        左侧历史对话标题
        用量限额
        方案的用量限额决定你在一段时间内可享受的 Gemini 用量。
        当前用量
        已使用 2%
        重置时间：20:17
        每周限额
        重置时间：12月2日17:17
        已使用 4%
      `,
      nowMs: fixedNow,
    });
    expect(realGemini[0].status).toBe("ok");
    expect(realGemini[0].metrics).toHaveLength(2);
    expect(realGemini[0].metrics[0].label).toBe("当前用量");
    expect(realGemini[0].metrics[0].remaining_pct).toBe(98);
    expect(realGemini[0].metrics[0].reset_at).not.toBeNull();
    expect(Date.parse(realGemini[0].metrics[0].reset_at!)).toBeGreaterThan(fixedNow);
    expect(realGemini[0].metrics[1].label).toBe("每周限额");
    expect(realGemini[0].metrics[1].remaining_pct).toBe(96);
    expect(realGemini[0].metrics[1].reset_at).not.toBeNull();
    expect(Date.parse(realGemini[0].metrics[1].reset_at!)).toBeGreaterThan(fixedNow);
  });

  it("检测登录重定向页并诚实返回 needs_login", () => {
    const directLogin = parsePageByUrl({
      url: "https://gemini.google.com/usage",
      text: "Sign in to continue\nUse your Google Account to access Gemini",
      nowMs: fixedNow,
    });
    expect(directLogin[0].status).toBe("needs_login");
  });

  it("解析 Google AI Credits 余额，且绝不误读韩元加购套餐价格", () => {
    const res = parsePageByUrl({
      url: "https://one.google.com/ai/credits",
      text: "Google AI Credits\n680 / 1,000 AI credits remaining\nResets in 12 days",
      nowMs: fixedNow,
    });
    expect(res[0].status).toBe("ok");
    expect(res[0].metrics[0].remaining_value).toBe(680);
    expect(res[0].metrics[0].total_value).toBe(1000);
    expect(res[0].metrics[0].remaining_pct).toBe(68);

    // 真实实机样本：仅包含购买 AI 点数方案，无余额数值
    const realPurchasePage = parsePageByUrl({
      url: "https://one.google.com/ai/credits",
      text: `
        获取 AI 点数
        AI 点数可让您在达到方案用量限额时继续使用 AI 模型和功能。
        2,500 抵用金 ₩36,000
        5,000 抵用金 ₩72,500
        20,000 抵用金 ₩290,000
      `,
      nowMs: fixedNow,
    });
    expect(realPurchasePage[0].status).toBe("active_only");
    expect(realPurchasePage[0].metrics).toHaveLength(0);
  });

  it("解析 Google One 存储容量（真实中文页面与英文/韩文）", () => {
    const realZh = parsePageByUrl({
      url: "https://one.google.com/storage",
      text: `
        您已获得 5 TB 的存储空间
        已使用 4.67 GB，共 5 TB
        存储空间详情
        Google 云端硬盘 3.62 GB
        Gmail 1.04 GB
        Google 相册 0 GB
      `,
    });
    expect(realZh[0].status).toBe("ok");
    expect(realZh[0].metrics[0].total_value).toBe(5);
    expect(realZh[0].metrics[0].remaining_value).toBe(4.995);
    expect(realZh[0].metrics[0].remaining_pct).toBe(99.9);
    expect(realZh[0].source_note).toContain("3.62 GB");

    const en = parsePageByUrl({
      url: "https://one.google.com/storage",
      text: "Storage\n0.85 TB of 5 TB used",
    });
    expect(en[0].status).toBe("ok");
    expect(en[0].metrics[0].remaining_value).toBe(4.15);
    expect(en[0].metrics[0].remaining_pct).toBe(83);

    const ko = parsePageByUrl({
      url: "https://one.google.com/storage",
      text: "저장용량\n5 TB 중 1 TB 사용",
    });
    expect(ko[0].status).toBe("ok");
    expect(ko[0].metrics[0].remaining_value).toBe(4);
    expect(ko[0].metrics[0].remaining_pct).toBe(80);
  });

  it("解析 Google One Benefits 真实中文权益页并激活对应条目", () => {
    const res = parsePageByUrl({
      url: "https://one.google.com/benefits",
      text: `
        Google Health Premium
        使用 Gemini，畅享 Google AI 的强大功能
        在 Gmail、Google 文档等产品中使用 Gemini
        Google Vids
        YouTube Premium Lite
      `,
    });
    const ids = res.map((i) => i.id);
    expect(ids).toContain("google.health_home");
    expect(ids).toContain("workspace.gemini_gmail");
    expect(ids).toContain("workspace.gemini_docs_sheets");
    expect(ids).toContain("gemini.deep_research");
    expect(ids).toContain("workspace.vids");
    expect(ids).toContain("youtube.premium_lite");
    expect(res.every((i) => i.status === "active_only")).toBe(true);
  });

  it("解析 Colab 计算单元与 Flow Credits（含 flow.google.com 重定向域）", () => {
    const colab = parsePageByUrl({
      url: "https://colab.research.google.com/",
      text: "156 / 200 compute units available",
    });
    expect(colab[0].status).toBe("ok");
    expect(colab[0].metrics[0].remaining_value).toBe(156);
    expect(colab[0].metrics[0].remaining_pct).toBe(78);

    const flow = parsePageByUrl({
      url: "https://flow.google.com/?pli=1",
      text: "Balance: 420 / 1,000 Flow credits",
    });
    expect(flow[0].status).toBe("ok");
    expect(flow[0].metrics[0].remaining_value).toBe(420);

    const flowHome = parsePageByUrl({
      url: "https://flow.google.com/",
      text: "Google Flow\nFlow Music\nPRO\nIntroducing Gemini Omni 1.2 Flash",
    });
    expect(flowHome.some((i) => i.id === "flow.credits" && i.status === "active_only")).toBe(true);
    expect(flowHome.some((i) => i.id === "flow.music" && i.status === "active_only")).toBe(true);
  });

  it("脱敏诊断文本正确隐藏用户邮箱、查询参数与侧栏聊天内容", () => {
    const diag = sanitizeDiagnosticText(
      "https://gemini.google.com/usage?authuser=0&secret=123",
      "左侧私密聊天记录\n78% 剩余",
      "使用限额 78% 剩余 user.test@gmail.com",
      ["[PROGRESSBAR label=5小时 value=22 max=100]"]
    );
    expect(diag).not.toContain("user.test@gmail.com");
    expect(diag).not.toContain("secret=123");
    expect(diag).not.toContain("左侧私密聊天记录");
    expect(diag).toContain("[邮箱已脱敏]");
    expect(diag).toContain("PROGRESSBARS:");
  });
});
