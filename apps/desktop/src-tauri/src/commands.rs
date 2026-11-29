use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

use crate::db::Database;
use crate::external_adapter::refresh_from_external_url;
use crate::models::{
    AppSettings, DashboardState, ExternalRefreshResult, HistoryPoint, SettingsPatch, WindowPosition,
};
use crate::tray::apply_display_mode;
use crate::win_desktop::{pin_to_bottom, set_click_through};

/// Tauri 全局共享状态
pub struct AppState {
    pub db: Arc<Database>,
}

#[tauri::command]
pub fn get_dashboard_state(state: State<'_, AppState>) -> Result<DashboardState, String> {
    state.db.get_dashboard_state()
}

#[tauri::command]
pub fn get_history(
    state: State<'_, AppState>,
    benefit_id: String,
    days: Option<i64>,
) -> Result<Vec<HistoryPoint>, String> {
    state.db.get_history(&benefit_id, days.unwrap_or(30))
}

#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    patch: SettingsPatch,
) -> Result<AppSettings, String> {
    let autostart_target = patch.autostart_enabled;
    let updated = state.db.update_settings(patch)?;

    if let Some(enable) = autostart_target {
        let mgr = app.autolaunch();
        let res = if enable { mgr.enable() } else { mgr.disable() };
        if let Err(e) = res {
            return Err(format!("更新开机自启状态失败: {e}"));
        }
    }

    if let Some(win) = app.get_webview_window("widget") {
        set_click_through(&win, updated.widget_locked);
    }
    let _ = app.emit("quota-updated", ());
    Ok(updated)
}

#[tauri::command]
pub fn toggle_pin_benefit(
    app: AppHandle,
    state: State<'_, AppState>,
    benefit_id: String,
    pinned: bool,
) -> Result<AppSettings, String> {
    let updated = state.db.set_pin(&benefit_id, pinned)?;
    let _ = app.emit("quota-updated", ());
    Ok(updated)
}

#[tauri::command]
pub fn switch_desktop_mode(
    app: AppHandle,
    state: State<'_, AppState>,
    mode: String,
) -> Result<AppSettings, String> {
    let updated = state.db.update_settings(SettingsPatch {
        display_mode: Some(mode),
        ..Default::default()
    })?;
    apply_display_mode(&app, &updated.display_mode, updated.widget_locked);
    let _ = app.emit("quota-updated", ());
    Ok(updated)
}

#[tauri::command]
pub fn toggle_widget_lock(
    app: AppHandle,
    state: State<'_, AppState>,
    locked: bool,
) -> Result<AppSettings, String> {
    let updated = state.db.update_settings(SettingsPatch {
        widget_locked: Some(locked),
        ..Default::default()
    })?;
    if let Some(win) = app.get_webview_window("widget") {
        set_click_through(&win, updated.widget_locked);
    }
    let _ = app.emit("quota-updated", ());
    Ok(updated)
}

#[tauri::command]
pub fn repin_widget_bottom(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("widget") {
        pin_to_bottom(&win);
    }
    Ok(())
}

#[tauri::command]
pub fn open_dashboard_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("dashboard") {
        win.show().map_err(|e| format!("显示管理面板失败: {e}"))?;
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
    Ok(())
}

#[tauri::command]
pub fn hide_widget_window(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let settings = state.db.get_settings()?;
    let target = if settings.display_mode == "minibar" {
        "minibar"
    } else {
        "widget"
    };
    if let Some(win) = app.get_webview_window(target) {
        let _ = win.hide();
    }
    Ok(())
}

#[tauri::command]
pub fn regenerate_bridge_token(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<AppSettings, String> {
    let updated = state.db.regenerate_bridge_token()?;
    let _ = app.emit("quota-updated", ());
    Ok(updated)
}

#[tauri::command]
pub fn save_window_position(
    state: State<'_, AppState>,
    label: String,
    x: i32,
    y: i32,
) -> Result<(), String> {
    state
        .db
        .save_window_position(&label, WindowPosition { x, y })?;
    Ok(())
}

#[tauri::command]
pub async fn refresh_external_adapter(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ExternalRefreshResult, String> {
    let res = refresh_from_external_url(&state.db).await;
    if res.ok {
        let _ = app.emit("quota-updated", ());
    }
    Ok(res)
}

#[tauri::command]
pub fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://127.0.0.1") {
        return Err("仅允许打开 HTTPS 官方链接".to_string());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| format!("打开浏览器失败: {e}"))
}

#[tauri::command]
pub fn send_test_notification(app: AppHandle) -> Result<(), String> {
    app.notification()
        .builder()
        .title("Google AI Pro Dashboard 通知测试")
        .body("桌面通知工作正常。当任一核心额度低于预警阈值时将在此提醒。")
        .show()
        .map_err(|e| format!("发送系统通知失败: {e}"))
}

#[tauri::command]
pub fn inject_demo_preview(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    state.db.inject_demo_preview()?;
    let _ = app.emit("quota-updated", ());
    Ok(())
}

#[tauri::command]
pub fn clear_demo_preview(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    state.db.clear_demo_snapshots()?;
    let _ = app.emit("quota-updated", ());
    Ok(())
}
