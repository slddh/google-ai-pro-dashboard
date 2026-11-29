use tauri::{PhysicalPosition, Position, WebviewWindow};

use crate::models::WindowPosition;

/// 应用 Windows 原生桌面贴底与 Alt+Tab 隐藏样式
pub fn configure_widget_window(window: &WebviewWindow, locked: bool) {
    let _ = window.set_skip_taskbar(true);
    let _ = window.set_always_on_bottom(true);
    let _ = window.set_ignore_cursor_events(locked);

    #[cfg(target_os = "windows")]
    apply_win32_toolwindow_and_bottom(window, true);
}

/// 应用迷你置顶条样式（置顶、跳过任务栏、从 Alt+Tab 隐藏）
pub fn configure_minibar_window(window: &WebviewWindow) {
    let _ = window.set_skip_taskbar(true);
    let _ = window.set_always_on_top(true);

    #[cfg(target_os = "windows")]
    apply_win32_toolwindow_and_bottom(window, false);
}

/// 将挂件置于桌面底层并避免被常规窗口切换干扰
pub fn pin_to_bottom(window: &WebviewWindow) {
    let _ = window.set_always_on_bottom(true);
    #[cfg(target_os = "windows")]
    apply_win32_toolwindow_and_bottom(window, true);
}

/// 切换鼠标穿透防误触
pub fn set_click_through(window: &WebviewWindow, locked: bool) {
    let _ = window.set_ignore_cursor_events(locked);
}

/// 恢复已保存的窗口坐标（若存在）
pub fn restore_position(window: &WebviewWindow, pos: &Option<WindowPosition>) {
    if let Some(p) = pos {
        let _ = window.set_position(Position::Physical(PhysicalPosition::new(p.x, p.y)));
    }
}

#[cfg(target_os = "windows")]
fn apply_win32_toolwindow_and_bottom(window: &WebviewWindow, bottom: bool) {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, HWND_BOTTOM,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, WS_EX_APPWINDOW, WS_EX_NOACTIVATE,
        WS_EX_TOOLWINDOW,
    };

    let Ok(hwnd_raw) = window.hwnd() else {
        return;
    };
    let hwnd = hwnd_raw.0 as HWND;
    unsafe {
        let mut ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        ex_style |= WS_EX_TOOLWINDOW as isize;
        ex_style &= !(WS_EX_APPWINDOW as isize);
        if bottom {
            ex_style |= WS_EX_NOACTIVATE as isize;
        }
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style);

        if bottom {
            SetWindowPos(
                hwnd,
                HWND_BOTTOM,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }
}
