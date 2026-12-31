use std::io::Cursor;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use base64::Engine as _;
use serde::Serialize;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, WindowEvent};
use tauri_plugin_autostart::ManagerExt as AutostartExt;
use tauri_plugin_clipboard_manager::ClipboardExt;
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
    "downloads",
    "documents",
    "desktop",
    "pictures",
];

#[cfg(target_os = "windows")]
#[link(name = "user32")]
extern "system" {
    fn keybd_event(b_vk: u8, b_scan: u8, dw_flags: u32, dw_extra_info: usize);
    fn LockWorkStation() -> i32;
}

struct DesktopState {
    active_shortcut: Mutex<String>,
    quickbar_pinned: AtomicBool,
    capturing_screen: AtomicBool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopInfo {
    is_desktop: bool,
    version: String,
    platform: String,
    window_label: String,
    active_shortcut: String,
    main_shortcut: String,
    voice_shortcut: String,
    clipboard_shortcut: String,
    screen_shortcut: String,
    hud_shortcut: String,
    always_on_top: bool,
    autostart_enabled: bool,
    quickbar_pinned: bool,
    allowed_apps: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScreenSnapshot {
    base64: String,
    mime_type: String,
    width: u32,
    height: u32,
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
    if let Some(qb) = app.get_webview_window("quickbar") {
        let _ = qb.hide();
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn toggle_main_visibility(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(false);
        let is_minimized = window.is_minimized().unwrap_or(false);
        // Corrige o bug de foco roubado pela bandeja do Windows:
        // se a janela já está visível e não minimizada, oculta imediatamente.
        if is_visible && !is_minimized {
            let _ = window.hide();
        } else {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
            let _ = window.emit("bastian:desktop-action", "summon");
        }
    }
}

fn show_quickbar(app: &AppHandle, action: Option<&str>) {
    if let Some(qb) = app.get_webview_window("quickbar") {
        let _ = qb.center();
        let _ = qb.show();
        let _ = qb.set_focus();
        let payload = action.unwrap_or("focus");
        let _ = qb.emit("bastian:quickbar-action", payload);
    } else {
        show_and_focus_main(app);
    }
}

fn toggle_quickbar(app: &AppHandle) {
    if let Some(qb) = app.get_webview_window("quickbar") {
        let is_visible = qb.is_visible().unwrap_or(false);
        if is_visible {
            let _ = qb.hide();
        } else {
            show_quickbar(app, Some("focus"));
        }
    } else {
        toggle_main_visibility(app);
    }
}

fn trigger_main_action(app: &AppHandle, action: &str) {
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
    let quickbar_pinned = state.quickbar_pinned.load(Ordering::Relaxed);

    Ok(DesktopInfo {
        is_desktop: true,
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        window_label: window.label().to_string(),
        active_shortcut,
        main_shortcut: "Ctrl+Alt+B".to_string(),
        voice_shortcut: "Ctrl+Alt+V".to_string(),
        clipboard_shortcut: "Ctrl+Alt+C".to_string(),
        screen_shortcut: "Ctrl+Alt+S".to_string(),
        hud_shortcut: "Ctrl+Alt+H".to_string(),
        always_on_top,
        autostart_enabled,
        quickbar_pinned,
        allowed_apps: ALLOWED_LOCAL_APPS.iter().map(|s| s.to_string()).collect(),
    })
}

#[tauri::command]
fn minimize_window(window: WebviewWindow) -> Result<(), String> {
    ensure_trusted_origin(&window)?;
    if window.label() == "quickbar" {
        return window
            .hide()
            .map_err(|e| format!("Falha ao ocultar barra rápida: {e}"));
    }
    window
        .minimize()
        .map_err(|e| format!("Falha ao minimizar janela: {e}"))
}

#[tauri::command]
fn show_main_window(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    ensure_trusted_origin(&window)?;
    show_and_focus_main(&app);
    Ok(())
}

#[tauri::command]
fn hide_quickbar(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    ensure_trusted_origin(&window)?;
    if let Some(qb) = app.get_webview_window("quickbar") {
        let _ = qb.hide();
    }
    Ok(())
}

#[tauri::command]
fn open_quickbar(app: AppHandle, window: WebviewWindow, action: Option<String>) -> Result<(), String> {
    ensure_trusted_origin(&window)?;
    show_quickbar(&app, action.as_deref());
    Ok(())
}

#[tauri::command]
fn set_quickbar_pinned(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    pinned: bool,
) -> Result<bool, String> {
    ensure_trusted_origin(&window)?;
    state.quickbar_pinned.store(pinned, Ordering::Relaxed);
    Ok(pinned)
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
fn read_clipboard_text(app: AppHandle, window: WebviewWindow) -> Result<String, String> {
    ensure_trusted_origin(&window)?;
    app.clipboard()
        .read_text()
        .map_err(|e| format!("Não foi possível ler a área de transferência: {e}"))
}

#[tauri::command]
fn write_clipboard_text(app: AppHandle, window: WebviewWindow, text: String) -> Result<(), String> {
    ensure_trusted_origin(&window)?;
    app.clipboard()
        .write_text(text)
        .map_err(|e| format!("Não foi possível copiar para a área de transferência: {e}"))
}

#[tauri::command]
fn capture_screen_snapshot(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<ScreenSnapshot, String> {
    ensure_trusted_origin(&window)?;

    state.capturing_screen.store(true, Ordering::Relaxed);

    let qb_was_visible = app
        .get_webview_window("quickbar")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);

    if qb_was_visible {
        if let Some(qb) = app.get_webview_window("quickbar") {
            let _ = qb.hide();
        }
        std::thread::sleep(Duration::from_millis(160));
    }

    let capture_res = (|| -> Result<ScreenSnapshot, String> {
        let monitors = xcap::Monitor::all()
            .map_err(|e| format!("Não foi possível listar monitores: {e}"))?;
        let monitor = monitors
            .into_iter()
            .find(|m| m.is_primary().unwrap_or(false))
            .or_else(|| xcap::Monitor::all().ok()?.into_iter().next())
            .ok_or_else(|| "Nenhum monitor ativo encontrado.".to_string())?;

        let rgba = monitor
            .capture_image()
            .map_err(|e| format!("Falha ao capturar tela: {e}"))?;

        let orig_w = rgba.width();
        let orig_h = rgba.height();
        let raw = rgba.into_raw();

        let dyn_img = image::DynamicImage::ImageRgba8(
            image::RgbaImage::from_raw(orig_w, orig_h, raw)
                .ok_or_else(|| "Falha ao converter imagem da tela.".to_string())?,
        );

        let max_w: u32 = 1280;
        let resized = if orig_w > max_w {
            let new_h = ((orig_h as f32) * (max_w as f32 / orig_w as f32)).round() as u32;
            dyn_img.resize(max_w, new_h.max(1), image::imageops::FilterType::Triangle)
        } else {
            dyn_img
        };

        let out_w = resized.width();
        let out_h = resized.height();
        let mut buf = Cursor::new(Vec::new());
        resized
            .to_rgb8()
            .write_to(&mut buf, image::ImageFormat::Jpeg)
            .map_err(|e| format!("Falha ao compactar captura em JPEG: {e}"))?;

        let b64 = base64::engine::general_purpose::STANDARD.encode(buf.into_inner());
        Ok(ScreenSnapshot {
            base64: b64,
            mime_type: "image/jpeg".to_string(),
            width: out_w,
            height: out_h,
        })
    })();

    if qb_was_visible {
        if let Some(qb) = app.get_webview_window("quickbar") {
            let _ = qb.show();
            let _ = qb.set_focus();
        }
    }

    state.capturing_screen.store(false, Ordering::Relaxed);
    capture_res
}

#[cfg(target_os = "windows")]
fn tap_virtual_key(vk: u8, repeat: u8) {
    const KEYEVENTF_KEYUP: u32 = 0x0002;
    for _ in 0..repeat {
        unsafe {
            keybd_event(vk, 0, 0, 0);
            keybd_event(vk, 0, KEYEVENTF_KEYUP, 0);
        }
    }
}

#[tauri::command]
fn control_pc_media(window: WebviewWindow, action: String) -> Result<String, String> {
    ensure_trusted_origin(&window)?;
    let normalized = action.trim().to_lowercase();

    #[cfg(target_os = "windows")]
    {
        match normalized.as_str() {
            "play_pause" => tap_virtual_key(0xB3, 1),
            "next" => tap_virtual_key(0xB0, 1),
            "prev" => tap_virtual_key(0xB1, 1),
            "mute" => tap_virtual_key(0xAD, 1),
            "volume_up" => tap_virtual_key(0xAF, 4),
            "volume_down" => tap_virtual_key(0xAE, 4),
            "lock_screen" => unsafe {
                let _ = LockWorkStation();
            },
            _ => return Err(format!("Ação de mídia/sistema desconhecida: '{normalized}'.")),
        }
        Ok(normalized)
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = normalized;
        Err("Controles de mídia/volume nativos estão habilitados para Windows.".to_string())
    }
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

    // Pastas seguras do perfil do usuário e executáveis da allowlist (sem cmd /C ou shell)
    #[cfg(target_os = "windows")]
    {
        if matches!(
            normalized.as_str(),
            "downloads" | "documents" | "desktop" | "pictures"
        ) {
            let profile = std::env::var("USERPROFILE")
                .map_err(|_| "Pasta de usuário não encontrada.".to_string())?;
            let sub = match normalized.as_str() {
                "downloads" => "Downloads",
                "documents" => "Documents",
                "desktop" => "Desktop",
                "pictures" => "Pictures",
                _ => "",
            };
            let target = std::path::PathBuf::from(profile).join(sub);
            Command::new("explorer.exe")
                .arg(target)
                .spawn()
                .map_err(|e| format!("Não foi possível abrir a pasta {normalized}: {e}"))?;
            return Ok(normalized);
        }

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
            "explorer" | "downloads" | "documents" | "desktop" | "pictures" => "xdg-open",
            "terminal" => "x-terminal-emulator",
            _ => return Err(format!("Aplicativo '{normalized}' indisponível neste sistema.")),
        };
        let mut cmd = Command::new(bin);
        if bin == "xdg-open" {
            cmd.arg(".");
        }
        cmd.spawn()
            .map_err(|e| format!("Não foi possível abrir {normalized}: {e}"))?;
        Ok(normalized)
    }
}

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let quickbar_item = MenuItem::with_id(app, "quickbar", "Barra Rápida (Alt+Espaço)", true, None::<&str>)?;
    let screen_item = MenuItem::with_id(app, "screen", "Ver Minha Tela (Ctrl+Alt+S)", true, None::<&str>)?;
    let clip_item = MenuItem::with_id(app, "clipboard", "Analisar Clipboard (Ctrl+Alt+C)", true, None::<&str>)?;
    let voice_item = MenuItem::with_id(app, "voice", "Ativar Voz (Ctrl+Alt+V)", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let toggle_item = MenuItem::with_id(app, "toggle", "Abrir / Ocultar Painel Completo", true, None::<&str>)?;
    let hud_item = MenuItem::with_id(app, "hud", "Modo HUD (Tela Cheia)", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let manha_item = MenuItem::with_id(app, "protocol_manha", "Protocolo Manhã", true, None::<&str>)?;
    let foco_item = MenuItem::with_id(app, "protocol_foco", "Protocolo Foco (25m)", true, None::<&str>)?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Sair do Bastian", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &quickbar_item,
            &screen_item,
            &clip_item,
            &voice_item,
            &sep1,
            &toggle_item,
            &hud_item,
            &sep2,
            &manha_item,
            &foco_item,
            &sep3,
            &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("bastian-tray")
        .tooltip("Bastian OS — Alt+Espaço para Barra Rápida")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "quickbar" => toggle_quickbar(app),
            "screen" => show_quickbar(app, Some("screen")),
            "clipboard" => show_quickbar(app, Some("clipboard")),
            "voice" => trigger_main_action(app, "voice"),
            "toggle" => toggle_main_visibility(app),
            "hud" => trigger_main_action(app, "hud"),
            "protocol_manha" => trigger_main_action(app, "protocol:manha"),
            "protocol_foco" => trigger_main_action(app, "protocol:foco"),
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

    // Atalho principal: chama/oculta a Barra Rápida flutuante (Quick Bar) sobre qualquer app!
    let summon_candidates = ["Alt+Space", "Ctrl+Shift+Space"];
    let mut registered = "Ctrl+Shift+Space".to_string();

    for candidate in summon_candidates {
        let res = gs.on_shortcut(candidate, |app_handle, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                toggle_quickbar(app_handle);
            }
        });
        if res.is_ok() {
            registered = candidate.to_string();
            break;
        }
    }

    // Painel completo do Bastian
    let _ = gs.on_shortcut("Ctrl+Alt+B", |app_handle, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            toggle_main_visibility(app_handle);
        }
    });

    // Ler Clipboard e abrir Quick Bar pronto para analisar/traduzir/resumir
    let _ = gs.on_shortcut("Ctrl+Alt+C", |app_handle, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            show_quickbar(app_handle, Some("clipboard"));
        }
    });

    // Ver minha tela: captura o monitor e abre Quick Bar pronto para ajudar
    let _ = gs.on_shortcut("Ctrl+Alt+S", |app_handle, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            show_quickbar(app_handle, Some("screen"));
        }
    });

    // Voz instantânea
    let _ = gs.on_shortcut("Ctrl+Alt+V", |app_handle, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            trigger_main_action(app_handle, "voice");
        }
    });

    // Modo HUD em tela cheia
    let _ = gs.on_shortcut("Ctrl+Alt+H", |app_handle, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            trigger_main_action(app_handle, "hud");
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
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(DesktopState {
            active_shortcut: Mutex::new("Alt+Space".to_string()),
            quickbar_pinned: AtomicBool::new(false),
            capturing_screen: AtomicBool::new(false),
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
        .on_window_event(|window, event| match event {
            // Fechar no "X" envia para a bandeja para manter Quick Bar e atalhos ativos 24/7
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                let _ = window.hide();
            }
            // Quick Bar fecha automaticamente ao clicar fora (a menos que esteja pinada ou capturando tela)
            WindowEvent::Focused(false) if window.label() == "quickbar" => {
                let state = window.state::<DesktopState>();
                if !state.quickbar_pinned.load(Ordering::Relaxed)
                    && !state.capturing_screen.load(Ordering::Relaxed)
                {
                    let _ = window.hide();
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            get_desktop_info,
            minimize_window,
            show_main_window,
            hide_quickbar,
            open_quickbar,
            set_quickbar_pinned,
            set_always_on_top,
            toggle_always_on_top,
            hide_to_tray,
            set_autostart,
            read_clipboard_text,
            write_clipboard_text,
            capture_screen_snapshot,
            control_pc_media,
            open_external_url,
            open_local_app
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao iniciar o Bastian Desktop");
}
