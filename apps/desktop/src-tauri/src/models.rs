use serde::{Deserialize, Serialize};

/// 数据可信度来源层级，确保前端清楚展示每项数据的真实采集方式
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DataTrustLevel {
    /// 来自 Chrome MV3 扩展从官方页面的只读提取
    BrowserBridge,
    /// 来自官方只读 API
    OfficialApi,
    /// 来自用户可选配置的外部本地适配器（例如 onWatch / AI Usage Hub JSON）
    ExternalAdapter,
    /// 官方未公开具体剩余额度，仅展示权益激活状态与直达入口
    Entitlement,
}

/// 权益项当前健康与同步状态
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BenefitStatus {
    /// 已拿到有效额度或快照
    Ok,
    /// 距离上次同步已超过 24 小时，保留旧值但标注已过期
    Stale,
    /// 检测到官方页面跳转到登录或验证页，需用户手动在 Chrome 登录后再同步
    NeedsLogin,
    /// 尚未首次同步或外部适配器不可达
    Unavailable,
    /// 仅确认会员权益已激活，无公开剩余数量
    ActiveOnly,
}

/// 单个权益下的细分额度指标（例如 5 小时窗口、每周额度、Credits 余额等）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct QuotaMetric {
    /// 指标名称，如 "5小时额度"、"每周额度"、"积分余额"
    pub label: String,
    /// 剩余百分比（0.0 ~ 100.0），无法计算百分比时为 None
    pub remaining_pct: Option<f64>,
    /// 剩余绝对数值（如 680、156、4.15）
    pub remaining_value: Option<f64>,
    /// 总额度数值（如 200、5.0、10.0）
    pub total_value: Option<f64>,
    /// 单位（"%"、"Credits"、"CU"、"TB"、"GB"、"USD" 等）
    pub unit: Option<String>,
    /// 下次额度重置时间的 ISO8601 字符串
    pub reset_at: Option<String>,
}

/// 聚合后的单个权益项视图（同时用于后端存储与前端渲染）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BenefitItem {
    pub id: String,
    pub category: String,
    pub name: String,
    pub description: String,
    pub trust_level: DataTrustLevel,
    pub status: BenefitStatus,
    pub metrics: Vec<QuotaMetric>,
    pub portal_url: String,
    pub pinned_to_widget: bool,
    pub updated_at: Option<String>,
    pub is_stale: bool,
    pub is_demo: bool,
    pub error_message: Option<String>,
    pub source_note: Option<String>,
}

/// 扩展或适配器上报的单项数据结构
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngestItem {
    pub id: String,
    pub trust_level: Option<DataTrustLevel>,
    pub status: BenefitStatus,
    #[serde(default)]
    pub metrics: Vec<QuotaMetric>,
    pub updated_at: Option<String>,
    pub is_demo: Option<bool>,
    pub error_message: Option<String>,
    pub source_note: Option<String>,
}

/// POST /api/ingest 请求体
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngestRequest {
    pub source: Option<String>,
    pub items: Vec<IngestItem>,
}

/// 90 天历史趋势点
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryPoint {
    pub id: i64,
    pub benefit_id: String,
    pub metric_label: String,
    pub remaining_pct: Option<f64>,
    pub remaining_value: Option<f64>,
    pub total_value: Option<f64>,
    pub unit: Option<String>,
    pub recorded_at: String,
}

/// 窗口坐标记录（用于多屏位置记忆）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct WindowPosition {
    pub x: i32,
    pub y: i32,
}

/// 应用全局设置
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub bridge_port: u16,
    pub bridge_token: String,
    /// "widget" | "minibar"
    pub display_mode: String,
    pub widget_locked: bool,
    pub widget_opacity: f64,
    pub widget_position: Option<WindowPosition>,
    pub minibar_position: Option<WindowPosition>,
    pub low_quota_threshold_pct: f64,
    pub external_adapter_url: String,
    pub autostart_enabled: bool,
    pub pinned_ids: Vec<String>,
}

/// 前端局部更新设置的补丁结构
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SettingsPatch {
    pub display_mode: Option<String>,
    pub widget_locked: Option<bool>,
    pub widget_opacity: Option<f64>,
    pub low_quota_threshold_pct: Option<f64>,
    pub external_adapter_url: Option<String>,
    pub autostart_enabled: Option<bool>,
}

/// 前端初始化及实时广播的完整状态快照
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardState {
    pub benefits: Vec<BenefitItem>,
    pub settings: AppSettings,
    pub bridge_url: String,
    pub last_sync_at: Option<String>,
    pub has_demo_data: bool,
}

/// 外部适配器手动刷新结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalRefreshResult {
    pub ok: bool,
    pub updated_count: usize,
    pub message: String,
}
