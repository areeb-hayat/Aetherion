//! The desktop shell: one window, the saves on disk, and a quiet goodbye. The whole game runs in the web view.
mod saves;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Manager, WebviewWindow, WindowEvent};

static LEAVING: AtomicBool = AtomicBool::new(false);

/// The game has written what it had to: close.
#[tauri::command]
fn leave(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn set_fullscreen(window: WebviewWindow, on: bool) -> Result<(), String> {
    window.set_fullscreen(on).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![saves::save_list, saves::save_read, saves::save_write, saves::save_delete, saves::picture_save, leave, set_fullscreen])
        .on_window_event(|window, event| {
            let WindowEvent::CloseRequested { api, .. } = event else { return };
            // asked a second time, or the page does not answer: go at once
            if LEAVING.swap(true, Ordering::SeqCst) { return; }
            let Some(view) = window.app_handle().get_webview_window(window.label()) else { return };
            if view.eval("Promise.resolve(window.__closing && window.__closing()).finally(() => window.__TAURI_INTERNALS__.invoke('leave'))").is_err() { return; }
            api.prevent_close();
            let app = window.app_handle().clone();
            std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_secs(4)); app.exit(0); });
        })
        .run(tauri::generate_context!())
        .expect("error while running Daisy Doctrine");
}
