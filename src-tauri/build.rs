fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "get_desktop_info",
                "minimize_window",
                "show_main_window",
                "hide_mini_window",
                "show_mini_window",
                "set_mini_size",
                "set_always_on_top",
                "toggle_always_on_top",
                "hide_to_tray",
                "set_autostart",
                "read_clipboard_text",
                "write_clipboard_text",
                "capture_screen_snapshot",
                "control_pc_media",
                "open_external_url",
                "open_local_app",
                "sync_pomodoro_state",
                "get_pomodoro_state",
                "send_pomodoro_control",
            ]),
        ),
    )
    .expect("Erro ao executar tauri-build");
}
