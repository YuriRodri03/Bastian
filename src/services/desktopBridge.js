// src/services/desktopBridge.js
// Ponte segura entre o frontend Web/PWA do Bastian e o backend nativo Tauri v2.
// Funciona sem dependências extras no bundle web graças a `withGlobalTauri: true`.

export const DESKTOP_RELEASE_URL = 'https://github.com/YuriRodri03/Bastian/releases/latest';

export const LOCAL_APP_ALIASES = {
  vscode: ['vscode', 'vs code', 'code', 'visual studio code'],
  spotify: ['spotify', 'musica', 'música'],
  discord: ['discord'],
  whatsapp: ['whatsapp', 'zap', 'wpp'],
  calculator: ['calculadora', 'calculator', 'calc'],
  notepad: ['bloco de notas', 'notepad', 'notas'],
  explorer: ['explorador', 'arquivos', 'explorer', 'pastas'],
  terminal: ['terminal', 'powershell', 'cmd', 'prompt', 'console'],
  settings: ['configuracoes', 'configurações', 'settings', 'ajustes do windows'],
  clock: ['relogio', 'relógio', 'alarme', 'clock'],
  calendar: ['calendario', 'calendário', 'calendar', 'outlook'],
  edge: ['edge', 'navegador', 'browser'],
  notion: ['notion'],
  obsidian: ['obsidian']
};

export const LOCAL_APP_LABELS = {
  vscode: 'VS Code',
  spotify: 'Spotify',
  discord: 'Discord',
  whatsapp: 'WhatsApp',
  calculator: 'Calculadora',
  notepad: 'Bloco de Notas',
  explorer: 'Explorador de Arquivos',
  terminal: 'Terminal',
  settings: 'Configurações do Windows',
  clock: 'Relógio / Alarmes',
  calendar: 'Calendário',
  edge: 'Microsoft Edge',
  notion: 'Notion',
  obsidian: 'Obsidian'
};

const getTauriGlobal = () => {
  if (typeof window === 'undefined') return null;
  return window.__TAURI__ || null;
};

export const isDesktopApp = () => {
  const tauri = getTauriGlobal();
  return Boolean(tauri?.core?.invoke);
};

export const resolveLocalAppKey = (input = '') => {
  const cleaned = String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (!cleaned) return null;
  if (LOCAL_APP_ALIASES[cleaned]) return cleaned;

  for (const [key, aliases] of Object.entries(LOCAL_APP_ALIASES)) {
    if (aliases.some((alias) => cleaned === alias || cleaned.includes(alias))) {
      return key;
    }
  }
  return null;
};

const invokeTauri = async (command, args = {}) => {
  const tauri = getTauriGlobal();
  if (!tauri?.core?.invoke) {
    throw new Error('Este recurso está disponível no Bastian Desktop (Windows).');
  }
  return tauri.core.invoke(command, args);
};

export const getDesktopInfo = async () => {
  if (!isDesktopApp()) {
    return {
      isDesktop: false,
      version: null,
      platform: 'web',
      activeShortcut: null,
      voiceShortcut: null,
      hudShortcut: null,
      alwaysOnTop: false,
      autostartEnabled: false,
      allowedApps: Object.keys(LOCAL_APP_ALIASES)
    };
  }
  return invokeTauri('get_desktop_info');
};

export const setDesktopAlwaysOnTop = async (enabled) =>
  invokeTauri('set_always_on_top', { enabled: Boolean(enabled) });

export const toggleDesktopAlwaysOnTop = async () => invokeTauri('toggle_always_on_top');

export const hideDesktopToTray = async () => invokeTauri('hide_to_tray');

export const setDesktopAutostart = async (enabled) =>
  invokeTauri('set_autostart', { enabled: Boolean(enabled) });

export const openDesktopLocalApp = async (appInput) => {
  const key = resolveLocalAppKey(appInput);
  if (!key) {
    throw new Error(
      `Aplicativo "${appInput}" não suportado. Opções: ${Object.values(LOCAL_APP_LABELS).join(', ')}.`
    );
  }
  const launchedKey = await invokeTauri('open_local_app', { appKey: key });
  return {
    key: launchedKey,
    label: LOCAL_APP_LABELS[launchedKey] || launchedKey
  };
};

export const openDesktopExternalUrl = async (url) => {
  if (!isDesktopApp()) {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  await invokeTauri('open_external_url', { url });
};

/**
 * Escuta eventos nativos enviados pela Bandeja (System Tray) ou Atalhos Globais.
 * Retorna uma função de cleanup síncrona.
 */
export const subscribeDesktopActions = (onAction) => {
  const tauri = getTauriGlobal();
  if (!tauri?.event?.listen || typeof onAction !== 'function') {
    return () => {};
  }

  let unlistenFn = null;
  let disposed = false;

  tauri.event
    .listen('bastian:desktop-action', (event) => {
      if (!disposed && event?.payload) {
        onAction(String(event.payload));
      }
    })
    .then((fn) => {
      if (disposed) fn();
      else unlistenFn = fn;
    })
    .catch(() => {
      /* ambiente sem permissao de evento */
    });

  return () => {
    disposed = true;
    if (typeof unlistenFn === 'function') {
      unlistenFn();
    }
  };
};
