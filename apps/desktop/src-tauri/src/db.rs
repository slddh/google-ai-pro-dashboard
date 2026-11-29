use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;

use chrono::{DateTime, Duration, Utc};
use rand::RngCore;
use rusqlite::{params, Connection, OptionalExtension};

use crate::catalog::{build_default_benefit, default_pinned_ids, GOOGLE_AI_PRO_CATALOG};
use crate::models::{
    AppSettings, BenefitItem, BenefitStatus, DashboardState, DataTrustLevel, HistoryPoint,
    IngestItem, QuotaMetric, SettingsPatch, WindowPosition,
};

/// 默认本地 HTTP Bridge 监听端口
pub const DEFAULT_BRIDGE_PORT: u16 = 43821;
/// 超过 24 小时未同步的定量数据视为已过期
const STALE_AFTER_HOURS: i64 = 24;
/// 历史记录保留天数
const HISTORY_RETENTION_DAYS: i64 = 90;

/// 线程安全的 SQLite 数据库管理器
pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    /// 打开指定路径数据库并初始化表结构与 WAL 模式
    pub fn open(db_path: &Path) -> Result<Self, String> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("创建数据库目录失败: {e}"))?;
        }
        let conn = Connection::open(db_path)
            .map_err(|e| format!("打开 SQLite 数据库失败: {e}"))?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS benefit_snapshots (
                id TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS quota_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                benefit_id TEXT NOT NULL,
                metric_label TEXT NOT NULL,
                remaining_pct REAL,
                remaining_value REAL,
                total_value REAL,
                unit TEXT,
                recorded_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_quota_history_lookup
                ON quota_history(benefit_id, recorded_at);
            ",
        )
        .map_err(|e| format!("初始化数据库表结构失败: {e}"))?;

        let db = Self {
            conn: Mutex::new(conn),
        };
        db.ensure_initial_settings()?;
        Ok(db)
    }

    /// 打开内存数据库（仅供单元测试使用）
    #[cfg(test)]
    pub fn open_in_memory() -> Self {
        let conn = Connection::open_in_memory().expect("创建内存 SQLite 失败");
        conn.execute_batch(
            "
            CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE benefit_snapshots (id TEXT PRIMARY KEY, payload_json TEXT NOT NULL, updated_at TEXT NOT NULL);
            CREATE TABLE quota_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                benefit_id TEXT NOT NULL,
                metric_label TEXT NOT NULL,
                remaining_pct REAL,
                remaining_value REAL,
                total_value REAL,
                unit TEXT,
                recorded_at TEXT NOT NULL
            );
            ",
        )
        .expect("初始化内存表失败");
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.ensure_initial_settings().expect("初始化默认设置失败");
        db
    }

    fn ensure_initial_settings(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
        let existing: Option<String> = conn
            .query_row(
                "SELECT value FROM settings WHERE key = 'app_settings'",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| format!("读取设置失败: {e}"))?;

        if existing.is_none() {
            let defaults = AppSettings {
                bridge_port: DEFAULT_BRIDGE_PORT,
                bridge_token: generate_bridge_token(),
                display_mode: "widget".to_string(),
                widget_locked: false,
                widget_opacity: 0.88,
                widget_position: None,
                minibar_position: None,
                low_quota_threshold_pct: 20.0,
                external_adapter_url: String::new(),
                autostart_enabled: false,
                pinned_ids: default_pinned_ids(),
            };
            let json = serde_json::to_string(&defaults)
                .map_err(|e| format!("序列化默认设置失败: {e}"))?;
            conn.execute(
                "INSERT INTO settings (key, value) VALUES ('app_settings', ?1)",
                params![json],
            )
            .map_err(|e| format!("写入默认设置失败: {e}"))?;
        }
        Ok(())
    }

    /// 获取当前全局设置
    pub fn get_settings(&self) -> Result<AppSettings, String> {
        let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
        let json: String = conn
            .query_row(
                "SELECT value FROM settings WHERE key = 'app_settings'",
                [],
                |row| row.get(0),
            )
            .map_err(|e| format!("读取设置失败: {e}"))?;
        serde_json::from_str(&json).map_err(|e| format!("反序列化设置失败: {e}"))
    }

    fn save_settings_locked(conn: &Connection, settings: &AppSettings) -> Result<(), String> {
        let json = serde_json::to_string(settings)
            .map_err(|e| format!("序列化设置失败: {e}"))?;
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('app_settings', ?1)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![json],
        )
        .map_err(|e| format!("保存设置失败: {e}"))?;
        Ok(())
    }

    /// 局部更新应用设置
    pub fn update_settings(&self, patch: SettingsPatch) -> Result<AppSettings, String> {
        let mut settings = self.get_settings()?;
        if let Some(mode) = patch.display_mode {
            if mode == "widget" || mode == "minibar" {
                settings.display_mode = mode;
            }
        }
        if let Some(locked) = patch.widget_locked {
            settings.widget_locked = locked;
        }
        if let Some(opacity) = patch.widget_opacity {
            settings.widget_opacity = opacity.clamp(0.35, 1.0);
        }
        if let Some(threshold) = patch.low_quota_threshold_pct {
            settings.low_quota_threshold_pct = threshold.clamp(5.0, 50.0);
        }
        if let Some(url) = patch.external_adapter_url {
            settings.external_adapter_url = url.trim().to_string();
        }
        if let Some(autostart) = patch.autostart_enabled {
            settings.autostart_enabled = autostart;
        }

        let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
        Self::save_settings_locked(&conn, &settings)?;
        Ok(settings)
    }

    /// 切换某权益是否钉选到桌面挂件
    pub fn set_pin(&self, benefit_id: &str, pinned: bool) -> Result<AppSettings, String> {
        let mut settings = self.get_settings()?;
        settings.pinned_ids.retain(|id| id != benefit_id);
        if pinned {
            settings.pinned_ids.push(benefit_id.to_string());
        }
        let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
        Self::save_settings_locked(&conn, &settings)?;
        Ok(settings)
    }

    /// 保存桌面窗口坐标
    pub fn save_window_position(
        &self,
        label: &str,
        pos: WindowPosition,
    ) -> Result<AppSettings, String> {
        let mut settings = self.get_settings()?;
        match label {
            "widget" => settings.widget_position = Some(pos),
            "minibar" => settings.minibar_position = Some(pos),
            _ => {}
        }
        let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
        Self::save_settings_locked(&conn, &settings)?;
        Ok(settings)
    }

    /// 重新生成 32 字节随机配对 Token
    pub fn regenerate_bridge_token(&self) -> Result<AppSettings, String> {
        let mut settings = self.get_settings()?;
        settings.bridge_token = generate_bridge_token();
        let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
        Self::save_settings_locked(&conn, &settings)?;
        Ok(settings)
    }

    /// 写入采集到的快照并追加历史趋势点（演示数据不污染真实历史曲线）
    pub fn upsert_snapshots(&self, items: &[IngestItem]) -> Result<usize, String> {
        let now_str = Utc::now().to_rfc3339();
        let cutoff = (Utc::now() - Duration::days(HISTORY_RETENTION_DAYS)).to_rfc3339();
        let mut conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("开启事务失败: {e}"))?;

        let mut updated = 0usize;
        for item in items {
            // 只允许写入已知目录 ID，防止脏数据注入
            if !GOOGLE_AI_PRO_CATALOG.iter().any(|c| c.id == item.id) {
                continue;
            }
            let ts = item
                .updated_at
                .clone()
                .unwrap_or_else(|| now_str.clone());
            let mut normalized = item.clone();
            normalized.updated_at = Some(ts.clone());

            let payload_json = serde_json::to_string(&normalized)
                .map_err(|e| format!("序列化快照失败: {e}"))?;

            tx.execute(
                "INSERT INTO benefit_snapshots (id, payload_json, updated_at)
                 VALUES (?1, ?2, ?3)
                 ON CONFLICT(id) DO UPDATE SET
                    payload_json = excluded.payload_json,
                    updated_at = excluded.updated_at",
                params![item.id, payload_json, ts],
            )
            .map_err(|e| format!("写入快照失败: {e}"))?;

            let is_demo = item.is_demo.unwrap_or(false);
            if !is_demo && item.status == BenefitStatus::Ok {
                for metric in &item.metrics {
                    tx.execute(
                        "INSERT INTO quota_history
                            (benefit_id, metric_label, remaining_pct, remaining_value, total_value, unit, recorded_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                        params![
                            item.id,
                            metric.label,
                            metric.remaining_pct,
                            metric.remaining_value,
                            metric.total_value,
                            metric.unit,
                            ts
                        ],
                    )
                    .map_err(|e| format!("写入历史记录失败: {e}"))?;
                }
            }
            updated += 1;
        }

        // 清理超过 90 天的旧历史
        tx.execute(
            "DELETE FROM quota_history WHERE recorded_at < ?1",
            params![cutoff],
        )
        .map_err(|e| format!("清理过期历史失败: {e}"))?;

        tx.commit().map_err(|e| format!("提交事务失败: {e}"))?;
        Ok(updated)
    }

    /// 清除所有标记为演示数据的快照，恢复真实采集空态
    pub fn clear_demo_snapshots(&self) -> Result<(), String> {
        let mut to_delete = Vec::new();
        {
            let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
            let mut stmt = conn
                .prepare("SELECT id, payload_json FROM benefit_snapshots")
                .map_err(|e| format!("查询快照失败: {e}"))?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })
                .map_err(|e| format!("遍历快照失败: {e}"))?;
            for row in rows {
                let (id, payload) = row.map_err(|e| format!("读取快照行失败: {e}"))?;
                if let Ok(parsed) = serde_json::from_str::<IngestItem>(&payload) {
                    if parsed.is_demo.unwrap_or(false) {
                        to_delete.push(id);
                    }
                }
            }
        }
        if !to_delete.is_empty() {
            let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
            for id in to_delete {
                conn.execute("DELETE FROM benefit_snapshots WHERE id = ?1", params![id])
                    .map_err(|e| format!("删除演示快照失败: {e}"))?;
            }
        }
        Ok(())
    }

    /// 读取合并后的完整 Dashboard 状态
    pub fn get_dashboard_state(&self) -> Result<DashboardState, String> {
        let settings = self.get_settings()?;
        let snapshots = self.load_snapshot_map()?;
        let now = Utc::now();

        let mut last_sync_at: Option<String> = None;
        let mut has_demo_data = false;

        let benefits: Vec<BenefitItem> = GOOGLE_AI_PRO_CATALOG
            .iter()
            .map(|entry| {
                let mut item = build_default_benefit(entry, &settings.pinned_ids);
                if let Some(snap) = snapshots.get(entry.id) {
                    if let Some(trust) = &snap.trust_level {
                        item.trust_level = trust.clone();
                    }
                    item.status = snap.status.clone();
                    item.metrics = snap.metrics.clone();
                    item.updated_at = snap.updated_at.clone();
                    item.error_message = snap.error_message.clone();
                    item.source_note = snap.source_note.clone();
                    item.is_demo = snap.is_demo.unwrap_or(false);
                    if item.is_demo {
                        has_demo_data = true;
                    }

                    // 判断定量数据是否已过期（超过 24 小时）
                    if let Some(ts) = &snap.updated_at {
                        if last_sync_at.as_ref().map_or(true, |cur| ts > cur) {
                            last_sync_at = Some(ts.clone());
                        }
                        if item.status == BenefitStatus::Ok && is_timestamp_stale(ts, now) {
                            item.is_stale = true;
                            item.status = BenefitStatus::Stale;
                        }
                    }
                }
                item
            })
            .collect();

        let bridge_url = format!("http://127.0.0.1:{}", settings.bridge_port);
        Ok(DashboardState {
            benefits,
            settings,
            bridge_url,
            last_sync_at,
            has_demo_data,
        })
    }

    fn load_snapshot_map(&self) -> Result<HashMap<String, IngestItem>, String> {
        let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
        let mut stmt = conn
            .prepare("SELECT id, payload_json FROM benefit_snapshots")
            .map_err(|e| format!("查询快照失败: {e}"))?;
        let rows = stmt
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .map_err(|e| format!("遍历快照失败: {e}"))?;

        let mut map = HashMap::new();
        for row in rows {
            let (id, payload) = row.map_err(|e| format!("读取快照失败: {e}"))?;
            if let Ok(parsed) = serde_json::from_str::<IngestItem>(&payload) {
                map.insert(id, parsed);
            }
        }
        Ok(map)
    }

    /// 查询指定权益过去 N 天（最多 90 天）的趋势数据
    pub fn get_history(&self, benefit_id: &str, days: i64) -> Result<Vec<HistoryPoint>, String> {
        let clamped_days = days.clamp(1, HISTORY_RETENTION_DAYS);
        let since = (Utc::now() - Duration::days(clamped_days)).to_rfc3339();
        let conn = self.conn.lock().map_err(|e| format!("数据库锁异常: {e}"))?;
        let mut stmt = conn
            .prepare(
                "SELECT id, benefit_id, metric_label, remaining_pct, remaining_value, total_value, unit, recorded_at
                 FROM quota_history
                 WHERE benefit_id = ?1 AND recorded_at >= ?2
                 ORDER BY recorded_at ASC",
            )
            .map_err(|e| format!("查询历史记录失败: {e}"))?;

        let rows = stmt
            .query_map(params![benefit_id, since], |row| {
                Ok(HistoryPoint {
                    id: row.get(0)?,
                    benefit_id: row.get(1)?,
                    metric_label: row.get(2)?,
                    remaining_pct: row.get(3)?,
                    remaining_value: row.get(4)?,
                    total_value: row.get(5)?,
                    unit: row.get(6)?,
                    recorded_at: row.get(7)?,
                })
            })
            .map_err(|e| format!("映射历史记录失败: {e}"))?;

        let mut list = Vec::new();
        for row in rows {
            list.push(row.map_err(|e| format!("读取历史行失败: {e}"))?);
        }
        Ok(list)
    }

    /// 生成一组带明确 `is_demo = true` 标记的预览数据，方便首次体验桌面效果
    pub fn inject_demo_preview(&self) -> Result<(), String> {
        let now = Utc::now();
        let demo_items = vec![
            IngestItem {
                id: "gemini.web".to_string(),
                trust_level: Some(DataTrustLevel::BrowserBridge),
                status: BenefitStatus::Ok,
                metrics: vec![
                    QuotaMetric {
                        label: "5小时窗口".to_string(),
                        remaining_pct: Some(78.0),
                        remaining_value: Some(78.0),
                        total_value: Some(100.0),
                        unit: Some("%".to_string()),
                        reset_at: Some((now + Duration::minutes(135)).to_rfc3339()),
                    },
                    QuotaMetric {
                        label: "每周额度".to_string(),
                        remaining_pct: Some(62.0),
                        remaining_value: Some(62.0),
                        total_value: Some(100.0),
                        unit: Some("%".to_string()),
                        reset_at: Some((now + Duration::hours(84)).to_rfc3339()),
                    },
                ],
                updated_at: Some(now.to_rfc3339()),
                is_demo: Some(true),
                error_message: None,
                source_note: Some("演示预览数据（非真实账户余额）".to_string()),
            },
            IngestItem {
                id: "google_one.credits".to_string(),
                trust_level: Some(DataTrustLevel::BrowserBridge),
                status: BenefitStatus::Ok,
                metrics: vec![QuotaMetric {
                    label: "可用积分".to_string(),
                    remaining_pct: Some(68.0),
                    remaining_value: Some(680.0),
                    total_value: Some(1000.0),
                    unit: Some("Credits".to_string()),
                    reset_at: Some((now + Duration::days(12)).to_rfc3339()),
                }],
                updated_at: Some(now.to_rfc3339()),
                is_demo: Some(true),
                error_message: None,
                source_note: Some("演示预览数据（非真实账户余额）".to_string()),
            },
            IngestItem {
                id: "colab.compute".to_string(),
                trust_level: Some(DataTrustLevel::BrowserBridge),
                status: BenefitStatus::Ok,
                metrics: vec![QuotaMetric {
                    label: "计算单元".to_string(),
                    remaining_pct: Some(78.0),
                    remaining_value: Some(156.0),
                    total_value: Some(200.0),
                    unit: Some("CU".to_string()),
                    reset_at: None,
                }],
                updated_at: Some(now.to_rfc3339()),
                is_demo: Some(true),
                error_message: None,
                source_note: Some("演示预览数据（非真实账户余额）".to_string()),
            },
            IngestItem {
                id: "google_one.storage".to_string(),
                trust_level: Some(DataTrustLevel::BrowserBridge),
                status: BenefitStatus::Ok,
                metrics: vec![QuotaMetric {
                    label: "剩余空间".to_string(),
                    remaining_pct: Some(83.0),
                    remaining_value: Some(4.15),
                    total_value: Some(5.0),
                    unit: Some("TB".to_string()),
                    reset_at: None,
                }],
                updated_at: Some(now.to_rfc3339()),
                is_demo: Some(true),
                error_message: None,
                source_note: Some("演示预览数据（非真实账户余额）".to_string()),
            },
            IngestItem {
                id: "notebooklm.usage".to_string(),
                trust_level: Some(DataTrustLevel::BrowserBridge),
                status: BenefitStatus::Ok,
                metrics: vec![QuotaMetric {
                    label: "会话余量".to_string(),
                    remaining_pct: Some(92.0),
                    remaining_value: Some(92.0),
                    total_value: Some(100.0),
                    unit: Some("%".to_string()),
                    reset_at: Some((now + Duration::minutes(200)).to_rfc3339()),
                }],
                updated_at: Some(now.to_rfc3339()),
                is_demo: Some(true),
                error_message: None,
                source_note: Some("演示预览数据（非真实账户余额）".to_string()),
            },
        ];
        self.upsert_snapshots(&demo_items)?;
        Ok(())
    }
}

/// 生成 32 字节（64 位十六进制）高熵随机桥接 Token
pub fn generate_bridge_token() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    hex::encode(bytes)
}

fn is_timestamp_stale(ts: &str, now: DateTime<Utc>) -> bool {
    match DateTime::parse_from_rfc3339(ts) {
        Ok(parsed) => now.signed_duration_since(parsed.with_timezone(&Utc)) > Duration::hours(STALE_AFTER_HOURS),
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_settings_and_token_generation() {
        let db = Database::open_in_memory();
        let s1 = db.get_settings().expect("获取默认设置失败");
        assert_eq!(s1.bridge_port, DEFAULT_BRIDGE_PORT);
        assert_eq!(s1.bridge_token.len(), 64);

        let s2 = db.regenerate_bridge_token().expect("重置 Token 失败");
        assert_eq!(s2.bridge_token.len(), 64);
        assert_ne!(s1.bridge_token, s2.bridge_token);
    }

    #[test]
    fn test_snapshot_upsert_and_history_recording() {
        let db = Database::open_in_memory();
        let now = Utc::now().to_rfc3339();
        let item = IngestItem {
            id: "gemini.web".to_string(),
            trust_level: Some(DataTrustLevel::BrowserBridge),
            status: BenefitStatus::Ok,
            metrics: vec![QuotaMetric {
                label: "5小时窗口".to_string(),
                remaining_pct: Some(74.5),
                remaining_value: Some(74.5),
                total_value: Some(100.0),
                unit: Some("%".to_string()),
                reset_at: None,
            }],
            updated_at: Some(now),
            is_demo: Some(false),
            error_message: None,
            source_note: Some("测试同步".to_string()),
        };
        let count = db.upsert_snapshots(&[item]).expect("写入快照失败");
        assert_eq!(count, 1);

        let state = db.get_dashboard_state().expect("获取状态失败");
        let gemini = state
            .benefits
            .iter()
            .find(|b| b.id == "gemini.web")
            .expect("缺少 gemini.web");
        assert_eq!(gemini.status, BenefitStatus::Ok);
        assert!(!gemini.is_stale);
        assert_eq!(gemini.metrics[0].remaining_pct, Some(74.5));

        let history = db.get_history("gemini.web", 30).expect("查询历史失败");
        assert_eq!(history.len(), 1);
    }

    #[test]
    fn test_stale_detection_over_24_hours() {
        let db = Database::open_in_memory();
        let old_ts = (Utc::now() - Duration::hours(26)).to_rfc3339();
        let item = IngestItem {
            id: "google_one.credits".to_string(),
            trust_level: Some(DataTrustLevel::BrowserBridge),
            status: BenefitStatus::Ok,
            metrics: vec![QuotaMetric {
                label: "可用积分".to_string(),
                remaining_pct: Some(50.0),
                remaining_value: Some(500.0),
                total_value: Some(1000.0),
                unit: Some("Credits".to_string()),
                reset_at: None,
            }],
            updated_at: Some(old_ts),
            is_demo: Some(false),
            error_message: None,
            source_note: None,
        };
        db.upsert_snapshots(&[item]).expect("写入过期快照失败");
        let state = db.get_dashboard_state().expect("获取状态失败");
        let credits = state
            .benefits
            .iter()
            .find(|b| b.id == "google_one.credits")
            .unwrap();
        assert!(credits.is_stale);
        assert_eq!(credits.status, BenefitStatus::Stale);
    }
}
