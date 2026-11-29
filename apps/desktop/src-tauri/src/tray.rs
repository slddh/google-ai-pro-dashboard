use std::sync::Arc;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

use crate::db::Database;
use crate::models::SettingsPatch;
use crate::win_desktop::{configure_minibar_window, configure_widget_window, pin_to_bottom, set_click_through};

/// 构建 Windows 系统托盘图标与交互菜单
pub fn setup_tray(app: &AppHandle, db: Arc<Database>) -> Result<(), String> {
    let open_dash = MenuItem::with_id(app, "open_dashboard", "打开完整权益面板", true, None::<&str>)
        .map_err(|e| format!("创建菜单项失败: {e}"))?;
    let toggle_mode = MenuItem::with_id(app, "toggle_mode", "切换 挂件 / 迷你置顶条", true, None::<&str>)
        .map_err(|e| format!("创建菜单项失败: {e}"))?;
    let toggle_visible = MenuItem::with_id(app, "toggle_visible", "显示 / 隐藏桌面挂件", true, None::<&str>)
        .map_err(|e| format!("创建菜单项失败: {e}"))?;
    let toggle_lock = MenuItem::with_id(app, "toggle_lock", "锁定 / 解锁挂件防误触", true, None::<&str>)
        .map_err(|e| format!("创建菜单项失败: {e}"))?;
    let repin_bottom = MenuItem::with_id(app, "repin_bottom", "重置挂件到底层桌面", true, None::<&str>)
        .map_err(|e| format!("创建菜单项失败: {e}"))?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 Google AI Pro Dashboard", true, None::<&str>)
        .map_err(|e| format!("创建菜单项失败: {e}"))?;

    let menu = Menu::with_items(
        app,
        &[
            &open_dash,
            &toggle_mode,
            &toggle_visible,
            &toggle_lock,
            &repin_bottom,
            &quit_item,
        ],
    )
    .map_err(|e| format!("创建托盘菜单失败: {e}"))?;

    let mut builder = TrayIconBuilder::with_id("main_tray")
        .menu(&menu)
        .tooltip("Google AI Pro Dashboard — 权益与额度监控");

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let db_menu = db.clone();
    builder
        .on_menu_event(move |app, event| {
            handle_menu_action(app, &db_menu, event.id().as_ref());
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("dashboard") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
            }
        })
        .build(app)
        .map_err(|e| format!("注册系统托盘失败: {e}"))?;

    Ok(())
}

fn handle_menu_action(app: &AppHandle, db: &Database, action_id: &str) {
    match action_id {
        "open_dashboard" => {
            if let Some(win) = app.get_webview_window("dashboard") {
                let _ = win.show();
                let _ = win.unminimize();
                let _ = win.set_focus();
            }
        }
        "toggle_mode" => {
            if let Ok(settings) = db.get_settings() {
                let next = if settings.display_mode == "widget" {
                    "minibar"
                } else {
                    "widget"
                };
                if let Ok(updated) = db.update_settings(SettingsPatch {
                    display_mode: Some(next.to_string()),
                    ..Default::default()
                }) {
                    apply_display_mode(app, &updated.display_mode, updated.widget_locked);
                    let _ = app.emit("quota-updated", ());
                }
            }
        }
        "toggle_visible" => {
            if let Ok(settings) = db.get_settings() {
                let target_label = if settings.display_mode == "minibar" {
                    "minibar"
                } else {
                    "widget"
                };
                if let Some(win) = app.get_webview_window(target_label) {
                    if win.is_visible().unwrap_or(false) {
                        let _ = win.hide();
                    } else {
                        let _ = win.show();
                        if target_label == "widget" {
                            configure_widget_window(&win, settings.widget_locked);
                        } else {
                            configure_minibar_window(&win);
                        }
                    }
                }
            }
        }
        "toggle_lock" => {
            if let Ok(settings) = db.get_settings() {
                let next_lock = !settings.widget_locked;
                if let Ok(updated) = db.update_settings(SettingsPatch {
                    widget_locked: Some(next_lock),
                    ..Default::default()
                }) {
                    if let Some(win) = app.get_webview_window("widget") {
                        set_click_through(&win, updated.widget_locked);
                    }
                    let _ = app.emit("quota-updated", ());
                }
            }
        }
        "repin_bottom" => {
            if let Some(win) = app.get_webview_window("widget") {
                pin_to_bottom(&win);
            }
        }
        "quit" => {
            app.exit(0);
        }
        _ => {}
    }
}

/// 根据 display_mode 切换 widget 与 minibar 窗口显隐
pub fn apply_display_mode(app: &AppHandle, mode: &str, locked: bool) {
    let widget = app.get_webview_window("widget");
    let minibar = app.get_webview_window("minibar");

    if mode == "minibar" {
        if let Some(w) = widget {
            let _ = w.hide();
        }
        if let Some(m) = minibar {
            let _ = m.show();
            configure_minibar_window(&m);
        }
    } else {
        if let Some(m) = minibar {
            let _ = m.hide();
        }
        if let Some(w) = widget {
            let _ = w.show();
            configure_widget_window(&w, locked);
        }
    }
}
