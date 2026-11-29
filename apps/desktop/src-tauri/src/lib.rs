pub mod bridge_server;
pub mod catalog;
pub mod commands;
pub mod db;
pub mod external_adapter;
pub mod models;
pub mod tray;
pub mod win_desktop;

use std::sync::Arc;

use tauri::{Emitter, Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_notification::NotificationExt;

use crate::bridge_server::{start_bridge_server, BridgeState};
use crate::commands::AppState;
use crate::db::Database;
use crate::models::WindowPosition;
use crate::tray::{apply_display_mode, setup_tray};
use crate::win_desktop::{configure_minibar_window, configure_widget_window, restore_position};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("无法获取应用数据目录: {e}"))?;
            let db_path = app_data_dir.join("dashboard.db");
            let db = Arc::new(Database::open(&db_path)?);
            let settings = db.get_settings()?;

            app.manage(AppState { db: db.clone() });

            // 初始化系统托盘
            setup_tray(app.handle(), db.clone())?;

            // 恢复窗口位置、桌面贴底与显示模式
            if let Some(widget) = app.get_webview_window("widget") {
                restore_position(&widget, &settings.widget_position);
                configure_widget_window(&widget, settings.widget_locked);
            }
            if let Some(minibar) = app.get_webview_window("minibar") {
                restore_position(&minibar, &settings.minibar_position);
                configure_minibar_window(&minibar);
            }
            apply_display_mode(app.handle(), &settings.display_mode, settings.widget_locked);

            // 启动内嵌 Axum 本地 Bridge 服务
            let handle_for_emit = app.handle().clone();
            let handle_for_notify = app.handle().clone();
            let bridge_state = BridgeState::new(
                db.clone(),
                Some(Arc::new(move || {
                    let _ = handle_for_emit.emit("quota-updated", ());
                })),
                Some(Arc::new(move |title, body| {
                    let _ = handle_for_notify
                        .notification()
                        .builder()
                        .title(title)
                        .body(body)
                        .show();
                })),
            );
            let port = settings.bridge_port;
            tauri::async_runtime::spawn(async move {
                if let Err(err) = start_bridge_server(port, bridge_state).await {
                    eprintln!("Bridge 服务错误: {err}");
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            match event {
                // 关闭完整管理面板时仅隐藏到托盘，保持桌面挂件与同步桥后台运行
                WindowEvent::CloseRequested { api, .. } if window.label() == "dashboard" => {
                    api.prevent_close();
                    let _ = window.hide();
                }
                // 拖动桌面挂件或迷你条时自动记忆位置
                WindowEvent::Moved(pos)
                    if window.label() == "widget" || window.label() == "minibar" =>
                {
                    if let Some(state) = window.try_state::<AppState>() {
                        let _ = state.db.save_window_position(
                            window.label(),
                            WindowPosition { x: pos.x, y: pos.y },
                        );
                    }
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_dashboard_state,
            commands::get_history,
            commands::update_settings,
            commands::toggle_pin_benefit,
            commands::switch_desktop_mode,
            commands::toggle_widget_lock,
            commands::repin_widget_bottom,
            commands::open_dashboard_window,
            commands::hide_widget_window,
            commands::regenerate_bridge_token,
            commands::save_window_position,
            commands::refresh_external_adapter,
            commands::open_url,
            commands::send_test_notification,
            commands::inject_demo_preview,
            commands::clear_demo_preview,
        ])
        .run(tauri::generate_context!())
        .expect("启动 Google AI Pro Dashboard 失败");
}
