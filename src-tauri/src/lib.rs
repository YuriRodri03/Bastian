use std::process::Command;
use std::sync::Mutex;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, WindowEvent};
use tauri_plugin_autostart::ManagerExt as AutostartExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_opener::OpenerExt;
use url::Url;

const ALLOWED_LOCAL_APPS: &[&str] = &[
    "vscode",
    "spotify",
    "discord",
    "whatsapp",
    "calculator",
    "notepad",
    "explorer",
    "terminal",
    "settings",
    "clock",
    "calendar",
    "edge",
    "notion",
    "obsidian",
];

struct DesktopState {
    active_shortcut: Mutex<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopInfo {
    is_desktop: bool,
    version: String,
    platform: String,
    active_shortcut: String,
    voice_shortcut: String,
    hud_shortcut: String,
    always_on_top: bool,
    autostart_enabled: bool,
    allowed_apps: Vec<String>,
}

/// Defesa em profundidade: garante que apenas a origem oficial do Bastian
/// (ou localhost em desenvolvimento) possa invocar comandos nativos.
fn ensure_trusted_origin(window: &WebviewWindow) -> Result<(), String> {
    let url = window
        .url()
        .map_err(|_| "Não foi possível validar a origem da janela.".to_string())?;

    let host = url.host_str().unwrap_or_default();
    let scheme = url.scheme();

    let is_prod = scheme == "https" && host == "usebastian.vercel.app";
    let is_local = (scheme == "http" || scheme == "https" || scheme == "tauri")
        && (host == "localhost" || host == "127.0.0.1" || host == "tauri.localhost");

    if is_prod || is_local {
        Ok(())
    } else {
        Err(format!("Origem não autorizada para comandos nativos: {scheme}://{host}"))
    }
}

fn show_and_focus_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn toggle_main_visibility(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(false);
        let is_focused = window.is_focused().unwrap_or(false);
        if is_visible && is_focused {
            let _ = window.hide();
        } else {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
            let _ = window.emit("bastian:desktop-action", "summon");
        }
    }
}

fn trigger_desktop_action(app: &AppHandle, action: &str) {
    show_and_focus_main(app);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.emit("bastian:desktop-action", action);
    }
}

#[tauri::command]
fn get_desktop_info(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<DesktopInfo, String> {
    ensure_trusted_origin(&window)?;

    let active_shortcut = state
        .active_shortcut
        .lock()
        .map(|g| g.clone())
        .unwrap_or_else(|_| "Alt+Space".to_string());

    let always_on_top = window.is_always_on_top().unwrap_or(false);
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);

    Ok(DesktopInfo {
        is_desktop: true,
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        active_shortcut,
        voice_shortcut: "Ctrl+Alt+V".to_string(),
        hud_shortcut: "Ctrl+Alt+H".to_string(),
        always_on_top,
        autostart_enabled,
        allowed_apps: ALLOWED_LOCAL_APPS.iter().map(|s| s.to_string()).collect(),
    })
}

#[tauri::command]
fn set_always_on_top(window: WebviewWindow, enabled: bool) -> Result<bool, String> {
    ensure_trusted_origin(&window)?;
    window
        .set_always_on_top(enabled)
        .map_err(|e| format!("Falha ao alterar sempre no topo: {e}"))?;
    Ok(enabled)
}

#[tauri::command]
fn toggle_always_on_top(window: WebviewWindow) -> Result<bool, String> {
    ensure_trusted_origin(&window)?;
    let next = !window.is_always_on_top().unwrap_or(false);
    window
        .set_always_on_top(next)
        .map_err(|e| format!("Falha ao alternar sempre no topo: {e}"))?;
    Ok(next)
}

#[tauri::command]
fn hide_to_tray(window: WebviewWindow) -> Result<(), String> {
    ensure_trusted_origin(&window)?;
    window
        .hide()
        .map_err(|e| format!("Falha ao minimizar para a bandeja: {e}"))
}

#[tauri::command]
fn set_autostart(app: AppHandle, window: WebviewWindow, enabled: bool) -> Result<bool, String> {
    ensure_trusted_origin(&window)?;
    let manager = app.autolaunch();
    let res = if enabled {
        manager.enable()
    } else {
        manager.disable()
    };
    res.map_err(|e| format!("Falha ao atualizar inicialização com o sistema: {e}"))?;
    Ok(manager.is_enabled().unwrap_or(enabled))
}

#[tauri::command]
fn open_external_url(app: AppHandle, window: WebviewWindow, url: String) -> Result<(), String> {
    ensure_trusted_origin(&window)?;
    let parsed = Url::parse(url.trim()).map_err(|_| "URL inválida.".to_string())?;
    if parsed.scheme() != "https" && parsed.scheme() != "http" {
        return Err("Apenas links HTTP/HTTPS são permitidos.".to_string());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|e| format!("Não foi possível abrir o link: {e}"))
}

#[tauri::command]
fn open_local_app(app: AppHandle, window: WebviewWindow, app_key: String) -> Result<String, String> {
    ensure_trusted_origin(&window)?;

    let normalized = app_key.trim().to_lowercase();
    if !ALLOWED_LOCAL_APPS.contains(&normalized.as_str()) {
        return Err(format!(
            "Aplicativo '{normalized}' não está na lista segura do Bastian Desktop."
        ));
    }

    // URI schemes seguros (funcionam nativamente sem abrir console nem interpolação de shell)
    let uri_opt = match normalized.as_str() {
        "vscode" => Some("vscode://"),
        "spotify" => Some("spotify:"),
        "discord" => Some("discord:"),
        "whatsapp" => Some("whatsapp:"),
        "notion" => Some("notion:"),
        "obsidian" => Some("obsidian:"),
        "settings" => Some("ms-settings:"),
        "clock" => Some("ms-clock:"),
        "calendar" => Some("outlookcal:"),
        "edge" => Some("microsoft-edge:"),
        _ => None,
    };

    if let Some(uri) = uri_opt {
        app.opener()
            .open_url(uri, None::<&str>)
            .map_err(|e| format!("Não foi possível abrir {normalized}: {e}"))?;
        return Ok(normalized);
    }

    // Executáveis nativos seguros da allowlist (sem cmd /C ou shell)
    #[cfg(target_os = "windows")]
    {
        let bin = match normalized.as_str() {
            "calculator" => "calc.exe",
            "notepad" => "notepad.exe",
            "explorer" => "explorer.exe",
            "terminal" => "wt.exe",
            _ => return Err(format!("Aplicativo '{normalized}' indisponível no Windows.")),
        };

        let spawn_res = Command::new(bin).spawn();
        if spawn_res.is_err() && normalized == "terminal" {
            Command::new("powershell.exe")
                .spawn()
                .map_err(|e| format!("Não foi possível abrir o Terminal: {e}"))?;
        } else {
            spawn_res.map_err(|e| format!("Não foi possível abrir {normalized}: {e}"))?;
        }
        return Ok(normalized);
    }

    #[cfg(not(target_os = "windows"))]
    {
        let bin = match normalized.as_str() {
            "calculator" => "gnome-calculator",
            "notepad" => "gedit",
            "explorer" => "xdg-open",
            "terminal" => "x-terminal-emulator",
            _ => return Err(format!("Aplicativo '{normalized}' indisponível neste sistema.")),
        };
        let mut cmd = Command::new(bin);
        if normalized == "explorer" {
            cmd.arg(".");
        }
        cmd.spawn()
            .map_err(|e| format!("Não foi possível abrir {normalized}: {e}"))?;
        Ok(normalized)
    }
}

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let toggle_item = MenuItem::with_id(app, "toggle", "Mostrar / Ocultar Bastian", true, None::<&str>)?;
    let voice_item = MenuItem::with_id(app, "voice", "Ativar Voz (J.A.R.V.I.S.)", true, None::<&str>)?;
    let hud_item = MenuItem::with_id(app, "hud", "Modo HUD (Tela Cheia)", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let manha_item = MenuItem::with_id(app, "protocol_manha", "Protocolo Manhã", true, None::<&str>)?;
    let foco_item = MenuItem::with_id(app, "protocol_foco", "Protocolo Foco (25m)", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let top_item = MenuItem::with_id(app, "always_on_top", "Alternar Sempre no Topo", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Sair do Bastian", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &toggle_item,
            &voice_item,
            &hud_item,
            &sep1,
            &manha_item,
            &foco_item,
            &sep2,
            &top_item,
            &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("bastian-tray")
        .tooltip("Bastian OS — Assistente Pessoal")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "toggle" => toggle_main_visibility(app),
            "voice" => trigger_desktop_action(app, "voice"),
            "hud" => trigger_desktop_action(app, "hud"),
            "protocol_manha" => trigger_desktop_action(app, "protocol:manha"),
            "protocol_foco" => trigger_desktop_action(app, "protocol:foco"),
            "always_on_top" => {
                if let Some(window) = app.get_webview_window("main") {
                    let next = !window.is_always_on_top().unwrap_or(false);
                    let _ = window.set_always_on_top(next);
                    let _ = window.emit("bastian:desktop-action", format!("always_on_top:{next}"));
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_visibility(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

fn setup_global_shortcuts(app: &tauri::App) -> String {
    let gs = app.global_shortcut();

    let summon_candidates = ["Alt+Space", "Ctrl+Shift+Space"];
    let mut registered = "Ctrl+Shift+Space".to_string();

    for candidate in summon_candidates {
        let res = gs.on_shortcut(candidate, |app_handle, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                toggle_main_visibility(app_handle);
            }
        });
        if res.is_ok() {
            registered = candidate.to_string();
            break;
        }
    }

    let _ = gs.on_shortcut("Ctrl+Alt+V", |app_handle, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            trigger_desktop_action(app_handle, "voice");
        }
    });

    let _ = gs.on_shortcut("Ctrl+Alt+H", |app_handle, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            trigger_desktop_action(app_handle, "hud");
        }
    });

    registered
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let launched_on_autostart = std::env::args().any(|a| a == "--autostart");

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_and_focus_main(app);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(DesktopState {
            active_shortcut: Mutex::new("Alt+Space".to_string()),
        })
        .setup(move |app| {
            setup_tray(app)?;
            let active_shortcut = setup_global_shortcuts(app);
            if let Ok(mut guard) = app.state::<DesktopState>().active_shortcut.lock() {
                *guard = active_shortcut;
            }

            if launched_on_autostart {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            // Fechar a janela no "X" envia o Bastian para a bandeja (System Tray)
            // para continuar ouvindo atalhos globais em segundo plano.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_desktop_info,
            set_always_on_top,
            toggle_always_on_top,
            hide_to_tray,
            set_autostart,
            open_external_url,
            open_local_app
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao iniciar o Bastian Desktop");
}
