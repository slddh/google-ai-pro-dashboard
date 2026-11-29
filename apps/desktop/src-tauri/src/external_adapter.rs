use std::time::Duration;

use chrono::Utc;
use serde::Deserialize;

use crate::db::Database;
use crate::models::{BenefitStatus, DataTrustLevel, ExternalRefreshResult, IngestItem};

#[derive(Debug, Deserialize)]
struct ExternalPayload {
    #[serde(default)]
    items: Vec<IngestItem>,
    #[serde(default)]
    benefits: Vec<IngestItem>,
}

/// 从用户显式配置的外部只读 JSON 源拉取额度快照（如本地 onWatch / AI Usage Hub 导出服务）
pub async fn refresh_from_external_url(db: &Database) -> ExternalRefreshResult {
    let settings = match db.get_settings() {
        Ok(s) => s,
        Err(e) => {
            return ExternalRefreshResult {
                ok: false,
                updated_count: 0,
                message: format!("读取设置失败: {e}"),
            }
        }
    };

    let url = settings.external_adapter_url.trim().to_string();
    if url.is_empty() {
        return ExternalRefreshResult {
            ok: false,
            updated_count: 0,
            message: "尚未配置外部只读适配器 URL".to_string(),
        };
    }

    if !url.starts_with("http://127.0.0.1")
        && !url.starts_with("http://localhost")
        && !url.starts_with("https://")
    {
        return ExternalRefreshResult {
            ok: false,
            updated_count: 0,
            message: "安全策略仅允许访问本机回环或 HTTPS 外部只读源".to_string(),
        };
    }

    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(6))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return ExternalRefreshResult {
                ok: false,
                updated_count: 0,
                message: format!("创建 HTTP 客户端失败: {e}"),
            }
        }
    };

    let resp = match client.get(&url).send().await {
        Ok(r) => r,
        Err(e) => {
            return ExternalRefreshResult {
                ok: false,
                updated_count: 0,
                message: format!("连接外部适配器失败: {e}"),
            }
        }
    };

    if !resp.status().is_success() {
        return ExternalRefreshResult {
            ok: false,
            updated_count: 0,
            message: format!("外部适配器返回异常状态码: {}", resp.status()),
        };
    }

    let payload: ExternalPayload = match resp.json().await {
        Ok(p) => p,
        Err(e) => {
            return ExternalRefreshResult {
                ok: false,
                updated_count: 0,
                message: format!("解析外部适配器 JSON 失败: {e}"),
            }
        }
    };

    let mut items = if !payload.items.is_empty() {
        payload.items
    } else {
        payload.benefits
    };

    let now = Utc::now().to_rfc3339();
    for item in &mut items {
        item.trust_level = Some(DataTrustLevel::ExternalAdapter);
        if item.updated_at.is_none() {
            item.updated_at = Some(now.clone());
        }
        if item.metrics.is_empty() && item.status == BenefitStatus::Ok {
            item.status = BenefitStatus::Unavailable;
        }
    }

    match db.upsert_snapshots(&items) {
        Ok(count) => ExternalRefreshResult {
            ok: true,
            updated_count: count,
            message: format!("已从外部适配器更新 {count} 项数据"),
        },
        Err(e) => ExternalRefreshResult {
            ok: false,
            updated_count: 0,
            message: format!("写入外部数据失败: {e}"),
        },
    }
}
