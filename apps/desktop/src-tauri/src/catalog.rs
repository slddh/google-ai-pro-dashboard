use crate::models::{BenefitItem, BenefitStatus, DataTrustLevel};

/// 静态权益目录条目定义
pub struct CatalogEntry {
    pub id: &'static str,
    pub category: &'static str,
    pub name: &'static str,
    pub description: &'static str,
    pub default_trust: DataTrustLevel,
    pub portal_url: &'static str,
    pub default_pinned: bool,
}

/// 内置 22 项 Google AI Pro 权益完整目录（严格按真实公开页面与功能分类）
pub const GOOGLE_AI_PRO_CATALOG: &[CatalogEntry] = &[
    // 1. 对话与研究
    CatalogEntry {
        id: "gemini.web",
        category: "对话与研究",
        name: "Gemini 网页版",
        description: "5 小时滚动窗口与每周模型对话额度",
        default_trust: DataTrustLevel::BrowserBridge,
        portal_url: "https://gemini.google.com/usage",
        default_pinned: true,
    },
    CatalogEntry {
        id: "notebooklm.usage",
        category: "对话与研究",
        name: "Gemini Notebook",
        description: "原 NotebookLM：高达 500 个笔记本、每本 300 个来源与音视频概览额度",
        default_trust: DataTrustLevel::BrowserBridge,
        portal_url: "https://notebook.google.com/",
        default_pinned: true,
    },
    CatalogEntry {
        id: "gemini.deep_research",
        category: "对话与研究",
        name: "Deep Research",
        description: "多步骤深度研究报告生成权益",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://gemini.google.com/",
        default_pinned: false,
    },
    // 2. 创作与积分
    CatalogEntry {
        id: "google_one.credits",
        category: "创作与积分",
        name: "Google AI Credits",
        description: "Google AI Pro 额外 AI 积分余额与消费记录",
        default_trust: DataTrustLevel::BrowserBridge,
        portal_url: "https://one.google.com/ai/credits",
        default_pinned: true,
    },
    CatalogEntry {
        id: "flow.credits",
        category: "创作与积分",
        name: "Google Flow",
        description: "AI 影视创作工作室（含每月 Flow Credits 额度）",
        default_trust: DataTrustLevel::BrowserBridge,
        portal_url: "https://labs.google/fx/tools/flow",
        default_pinned: false,
    },
    CatalogEntry {
        id: "flow.music",
        category: "创作与积分",
        name: "Google Flow Music",
        description: "AI 音乐生成工具权益",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://labs.google/fx/tools/flow",
        default_pinned: false,
    },
    CatalogEntry {
        id: "gemini.nano_banana",
        category: "创作与积分",
        name: "Nano Banana 图像生成",
        description: "高阶 AI 图像生成与编辑额度",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://gemini.google.com/",
        default_pinned: false,
    },
    CatalogEntry {
        id: "gemini.veo",
        category: "创作与积分",
        name: "Veo 视频生成",
        description: "高阶 AI 视频生成权益",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://gemini.google.com/",
        default_pinned: false,
    },
    // 3. 云与算力
    CatalogEntry {
        id: "google_one.storage",
        category: "云与算力",
        name: "Google One 云存储",
        description: "跨 Drive、Gmail 与 Photos 共享的高容量云存储",
        default_trust: DataTrustLevel::BrowserBridge,
        portal_url: "https://one.google.com/storage",
        default_pinned: true,
    },
    CatalogEntry {
        id: "colab.compute",
        category: "云与算力",
        name: "Google Colab",
        description: "云端 GPU / TPU 计算单元（符合资格账户每月 200 CU）",
        default_trust: DataTrustLevel::BrowserBridge,
        portal_url: "https://colab.research.google.com/",
        default_pinned: true,
    },
    CatalogEntry {
        id: "google_cloud.credits",
        category: "云与算力",
        name: "Google Cloud 抵扣金",
        description: "符合资格账户每月 $10 Google Cloud / AI Studio 抵扣金",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://console.cloud.google.com/billing",
        default_pinned: false,
    },
    // 4. 编程与开发工具
    CatalogEntry {
        id: "antigravity.quota",
        category: "编程与开发",
        name: "Antigravity 模型额度",
        description: "支持对接外部本地只读适配器（如 AI Usage Hub / onWatch JSON）",
        default_trust: DataTrustLevel::ExternalAdapter,
        portal_url: "https://antigravity.google/",
        default_pinned: false,
    },
    CatalogEntry {
        id: "aistudio.limits",
        category: "编程与开发",
        name: "Google AI Studio",
        description: "API 速率限制与 Playground/Build 开发者额度页",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://aistudio.google.com/rate-limit",
        default_pinned: false,
    },
    CatalogEntry {
        id: "google.developer_program",
        category: "编程与开发",
        name: "Google Developer Program",
        description: "开发者专属权益与积分激活状态",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://developers.google.com/program",
        default_pinned: false,
    },
    CatalogEntry {
        id: "gemini.android_studio",
        category: "编程与开发",
        name: "Gemini in Android Studio",
        description: "Android 开发 AI 编程助手提升额度",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://developer.android.com/studio/preview/gemini",
        default_pinned: false,
    },
    // 5. 套件与会员权益
    CatalogEntry {
        id: "workspace.gemini_gmail",
        category: "套件与会员",
        name: "Gemini in Gmail",
        description: "邮件撰写、总结与智能回复助手",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://one.google.com/benefits",
        default_pinned: false,
    },
    CatalogEntry {
        id: "workspace.gemini_docs_sheets",
        category: "套件与会员",
        name: "Gemini in Docs / Sheets",
        description: "文档起草与电子表格分析助手",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://one.google.com/benefits",
        default_pinned: false,
    },
    CatalogEntry {
        id: "chrome.gemini",
        category: "套件与会员",
        name: "Gemini in Chrome",
        description: "浏览器内原生网页理解与助手功能",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://one.google.com/benefits",
        default_pinned: false,
    },
    CatalogEntry {
        id: "workspace.vids",
        category: "套件与会员",
        name: "Google Vids",
        description: "AI 视频协作与演示脚本制作",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://one.google.com/benefits",
        default_pinned: false,
    },
    CatalogEntry {
        id: "photos.ai",
        category: "套件与会员",
        name: "Google Photos AI",
        description: "魔法编辑等相册 AI 高级处理限制提升",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://photos.google.com/",
        default_pinned: false,
    },
    CatalogEntry {
        id: "google.health_home",
        category: "套件与会员",
        name: "Google Health / Home Premium",
        description: "部分地区包含的健康与智能家居增值权益",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://one.google.com/benefits",
        default_pinned: false,
    },
    CatalogEntry {
        id: "youtube.premium_lite",
        category: "套件与会员",
        name: "YouTube Premium Lite",
        description: "部分地区 Google AI Pro 捆绑的视频权益",
        default_trust: DataTrustLevel::Entitlement,
        portal_url: "https://one.google.com/benefits",
        default_pinned: false,
    },
];

/// 返回默认钉选到桌面挂件的权益 ID 列表
pub fn default_pinned_ids() -> Vec<String> {
    GOOGLE_AI_PRO_CATALOG
        .iter()
        .filter(|item| item.default_pinned)
        .map(|item| item.id.to_string())
        .collect()
}

/// 根据静态目录构造默认的初始权益列表（尚未发生首次同步前使用）
pub fn build_default_benefit(entry: &CatalogEntry, pinned_ids: &[String]) -> BenefitItem {
    let default_status = match entry.default_trust {
        DataTrustLevel::Entitlement => BenefitStatus::ActiveOnly,
        _ => BenefitStatus::Unavailable,
    };
    BenefitItem {
        id: entry.id.to_string(),
        category: entry.category.to_string(),
        name: entry.name.to_string(),
        description: entry.description.to_string(),
        trust_level: entry.default_trust.clone(),
        status: default_status,
        metrics: Vec::new(),
        portal_url: entry.portal_url.to_string(),
        pinned_to_widget: pinned_ids.iter().any(|id| id == entry.id),
        updated_at: None,
        is_stale: false,
        is_demo: false,
        error_message: None,
        source_note: None,
    }
}
