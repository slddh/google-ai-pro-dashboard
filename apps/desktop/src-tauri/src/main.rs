// 防止 Windows Release 构建弹出额外控制台窗口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    google_ai_pro_dashboard_lib::run();
}
