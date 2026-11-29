use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};

use axum::extract::State;
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{DateTime, Duration, Utc};
use serde_json::{json, Value};
use tower_http::cors::AllowOrigin;
use tower_http::cors::CorsLayer;

use crate::db::Database;
use crate::models::{BenefitStatus, DashboardState, IngestItem, IngestRequest};

/// 触发通知的回调函数签名：(标题, 正文)
pub type NotifyCallback = Arc<dyn Fn(&str, &str) + Send + Sync>;
/// 状态更新后的广播回调签名
pub type BroadcastCallback = Arc<dyn Fn() + Send + Sync>;

/// 共享桥接服务状态
#[derive(Clone)]
pub struct BridgeState {
    pub db: Arc<Database>,
    pub on_updated: Option<BroadcastCallback>,
    pub on_notify: Option<NotifyCallback>,
    /// 预警冷却表，避免同指标短时间内重复弹窗（冷却 2 小时）
    alert_cooldown: Arc<Mutex<HashMap<String, DateTime<Utc>>>>,
}

impl BridgeState {
    pub fn new(
        db: Arc<Database>,
        on_updated: Option<BroadcastCallback>,
        on_notify: Option<NotifyCallback>,
    ) -> Self {
        Self {
            db,
            on_updated,
            on_notify,
            alert_cooldown: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

/// 构造 Axum 路由，便于服务启动与单元测试复用
pub fn build_router(state: BridgeState) -> Router {
    // 严格限制仅本机页面和 Chrome 扩展来源可跨域调用
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(|origin: &HeaderValue, _| {
            let Ok(s) = origin.to_str() else {
                return false;
            };
            s.starts_with("chrome-extension://")
                || s.starts_with("http://127.0.0.1")
                || s.starts_with("http://localhost")
                || s.starts_with("http://tauri.localhost")
                || s.starts_with("https://tauri.localhost")
        }))
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([
            axum::http::header::CONTENT_TYPE,
            axum::http::HeaderName::from_static("x-bridge-token"),
        ]);

    Router::new()
        .route("/api/health", get(health_handler))
        .route("/api/ingest", post(ingest_handler))
        .route("/api/snapshot", get(snapshot_handler))
        .layer(cors)
        .with_state(state)
}

/// 启动仅监听 127.0.0.1 的本地 HTTP 服务
pub async fn start_bridge_server(port: u16, state: BridgeState) -> Result<(), String> {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .map_err(|e| format!("绑定本地端口 {addr} 失败: {e}"))?;
    let router = build_router(state);
    axum::serve(listener, router)
        .await
        .map_err(|e| format!("本地 HTTP 服务异常退出: {e}"))
}

async fn health_handler() -> Json<Value> {
    Json(json!({
        "ok": true,
        "service": "google-ai-pro-dashboard-bridge",
        "version": env!("CARGO_PKG_VERSION")
    }))
}

async fn snapshot_handler(
    State(state): State<BridgeState>,
    headers: HeaderMap,
) -> Result<Json<DashboardState>, (StatusCode, Json<Value>)> {
    verify_bridge_token(&state.db, &headers)?;
    let dash = state.db.get_dashboard_state().map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "ok": false, "error": e })),
        )
    })?;
    Ok(Json(dash))
}

async fn ingest_handler(
    State(state): State<BridgeState>,
    headers: HeaderMap,
    Json(payload): Json<IngestRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    verify_bridge_token(&state.db, &headers)?;
    if payload.items.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "error": "items 不能为空" })),
        ));
    }

    let updated = state.db.upsert_snapshots(&payload.items).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "ok": false, "error": e })),
        )
    })?;

    check_low_quota_alerts(&state, &payload.items);

    if let Some(cb) = &state.on_updated {
        cb();
    }

    Ok(Json(json!({
        "ok": true,
        "updated_count": updated,
        "source": payload.source.unwrap_or_else(|| "browser_bridge".to_string())
    })))
}

fn verify_bridge_token(
    db: &Database,
    headers: &HeaderMap,
) -> Result<(), (StatusCode, Json<Value>)> {
    let expected = db.get_settings().map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "ok": false, "error": e })),
        )
    })?;

    let provided = headers
        .get("x-bridge-token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    if !constant_time_eq(provided.as_bytes(), expected.bridge_token.as_bytes()) {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "error": "无效或缺失 X-Bridge-Token" })),
        ));
    }
    Ok(())
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() || a.is_empty() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn check_low_quota_alerts(state: &BridgeState, items: &[IngestItem]) {
    let Some(notify) = &state.on_notify else {
        return;
    };
    let Ok(settings) = state.db.get_settings() else {
        return;
    };
    let threshold = settings.low_quota_threshold_pct;
    let now = Utc::now();

    for item in items {
        if item.is_demo.unwrap_or(false) || item.status != BenefitStatus::Ok {
            continue;
        }
        for metric in &item.metrics {
            let Some(pct) = metric.remaining_pct else {
                continue;
            };
            if pct <= threshold {
                let alert_key = format!("{}:{}", item.id, metric.label);
                let should_send = {
                    let mut guard = match state.alert_cooldown.lock() {
                        Ok(g) => g,
                        Err(_) => continue,
                    };
                    let expired = guard
                        .get(&alert_key)
                        .map_or(true, |last| now.signed_duration_since(*last) >= Duration::hours(2));
                    if expired {
                        guard.insert(alert_key, now);
                        true
                    } else {
                        false
                    }
                };
                if should_send {
                    let title = "Google AI Pro 额度预警";
                    let body = format!(
                        "{}（{}）剩余额度已降至 {:.0}%（低于 {:.0}% 阈值）",
                        item.id, metric.label, pct, threshold
                    );
                    notify(title, &body);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::Request;
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    #[tokio::test]
    async fn test_health_and_auth_guard_and_ingest_roundtrip() {
        let db = Arc::new(Database::open_in_memory());
        let token = db.get_settings().unwrap().bridge_token;
        let router = build_router(BridgeState::new(db.clone(), None, None));

        // 1. /api/health 无需 Token 返回 200
        let res_health = router
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res_health.status(), StatusCode::OK);

        let body_json = serde_json::json!({
            "source": "test_extension",
            "items": [{
                "id": "gemini.web",
                "trust_level": "browser_bridge",
                "status": "ok",
                "metrics": [{
                    "label": "5小时窗口",
                    "remaining_pct": 81.0,
                    "remaining_value": 81.0,
                    "total_value": 100.0,
                    "unit": "%"
                }]
            }]
        });

        // 2. 缺失 Token 必须返回 401
        let res_unauth = router
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/ingest")
                    .header("content-type", "application/json")
                    .body(Body::from(body_json.to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res_unauth.status(), StatusCode::UNAUTHORIZED);

        // 3. 错误 Token 必须返回 401
        let res_wrong = router
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/ingest")
                    .header("content-type", "application/json")
                    .header("x-bridge-token", "wrong-token")
                    .body(Body::from(body_json.to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res_wrong.status(), StatusCode::UNAUTHORIZED);

        // 4. 正确 Token 写入成功并返回 200
        let res_ok = router
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/ingest")
                    .header("content-type", "application/json")
                    .header("x-bridge-token", token.as_str())
                    .body(Body::from(body_json.to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res_ok.status(), StatusCode::OK);

        // 5. 通过 /api/snapshot 可立即查到写入的新数值
        let res_snap = router
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/snapshot")
                    .header("x-bridge-token", token.as_str())
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res_snap.status(), StatusCode::OK);
        let bytes = res_snap.into_body().collect().await.unwrap().to_bytes();
        let snap: DashboardState = serde_json::from_slice(&bytes).unwrap();
        let gemini = snap.benefits.iter().find(|b| b.id == "gemini.web").unwrap();
        assert_eq!(gemini.status, BenefitStatus::Ok);
        assert_eq!(gemini.metrics[0].remaining_pct, Some(81.0));
    }
}
