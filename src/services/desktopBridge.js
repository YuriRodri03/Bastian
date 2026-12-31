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
  obsidian: ['obsidian'],
  downloads: ['downloads', 'pasta downloads', 'baixados'],
  documents: ['documentos', 'documents', 'pasta documentos'],
  desktop: ['area de trabalho', 'área de trabalho', 'desktop'],
  pictures: ['imagens', 'fotos', 'pictures', 'pasta imagens']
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
  obsidian: 'Obsidian',
  downloads: 'Pasta Downloads',
  documents: 'Pasta Documentos',
  desktop: 'Área de Trabalho',
  pictures: 'Pasta Imagens'
};

export const MEDIA_ACTION_ALIASES = {
  play_pause: [
    'play',
    'pause',
    'pausar',
    'pausar musica',
    'continuar musica',
    'tocar musica',
    'play pause',
    'play/pause'
  ],
  next: ['proxima', 'proxima musica', 'pular musica', 'avancar musica', 'next'],
  prev: ['anterior', 'musica anterior', 'voltar musica', 'prev', 'previous'],
  mute: ['mutar', 'silenciar', 'sem som', 'tirar som', 'mute', 'mudo'],
  volume_up: ['aumentar volume', 'subir volume', 'mais volume', 'volume mais', 'volume up'],
  volume_down: ['abaixar volume', 'diminuir volume', 'menos volume', 'volume menos', 'volume down'],
  lock_screen: ['bloquear pc', 'bloquear tela', 'trancar pc', 'bloquear computador', 'lock']
};

export const MEDIA_ACTION_LABELS = {
  play_pause: 'Play / Pause na mídia',
  next: 'Próxima faixa',
  prev: 'Faixa anterior',
  mute: 'Alternar mudo do PC',
  volume_up: 'Volume aumentado',
  volume_down: 'Volume diminuído',
  lock_screen: 'Tela do Windows bloqueada'
};

const getTauriGlobal = () => {
  if (typeof window === 'undefined') return null;
  return window.__TAURI__ || null;
};

export const isDesktopApp = () => {
  const tauri = getTauriGlobal();
  return Boolean(tauri?.core?.invoke);
};

export const isMiniWindowMode = () => {
  if (typeof window === 'undefined') return false;
  try {
    const mode = new URLSearchParams(window.location.search).get('mode');
    return mode === 'mini' || mode === 'quickbar';
  } catch {
    return false;
  }
};

// Alias de compatibilidade
export const isQuickBarMode = isMiniWindowMode;

const normalizeQuery = (input = '') =>
  String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export const resolveLocalAppKey = (input = '') => {
  const cleaned = normalizeQuery(input);
  if (!cleaned) return null;
  if (LOCAL_APP_ALIASES[cleaned]) return cleaned;

  for (const [key, aliases] of Object.entries(LOCAL_APP_ALIASES)) {
    if (aliases.some((alias) => cleaned === alias || cleaned.includes(alias))) {
      return key;
    }
  }
  return null;
};

export const resolveMediaAction = (input = '') => {
  const cleaned = normalizeQuery(input);
  if (!cleaned) return null;
  if (MEDIA_ACTION_ALIASES[cleaned]) return cleaned;

  for (const [key, aliases] of Object.entries(MEDIA_ACTION_ALIASES)) {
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
      windowLabel: 'web',
      activeShortcut: null,
      mainShortcut: null,
      voiceShortcut: null,
      clipboardShortcut: null,
      screenShortcut: null,
      hudShortcut: null,
      alwaysOnTop: false,
      autostartEnabled: false,
      allowedApps: Object.keys(LOCAL_APP_ALIASES)
    };
  }
  return invokeTauri('get_desktop_info');
};

export const minimizeDesktopWindow = async () => invokeTauri('minimize_window');

export const showMainDesktopWindow = async () => invokeTauri('show_main_window');

export const showMiniWindow = async (expanded = false, action = null) =>
  invokeTauri('show_mini_window', {
    expanded: Boolean(expanded),
    ...(action ? { action } : {})
  });

export const hideMiniWindow = async () => invokeTauri('hide_mini_window');

export const setMiniWindowSize = async (width, height) =>
  invokeTauri('set_mini_size', { width: Number(width), height: Number(height) });

// Aliases de compatibilidade
export const openQuickBar = (action = 'expand') => showMiniWindow(true, action);
export const hideQuickBar = () => hideMiniWindow();

export const syncDesktopPomodoroState = async (state) => {
  if (!isDesktopApp()) return;
  try {
    await invokeTauri('sync_pomodoro_state', { payload: JSON.stringify(state) });
  } catch {
    /* ignora se janela ainda inicializando */
  }
};

export const getDesktopPomodoroState = async () => {
  if (!isDesktopApp()) return null;
  try {
    const raw = await invokeTauri('get_pomodoro_state');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const sendDesktopPomodoroControl = async (action) =>
  invokeTauri('send_pomodoro_control', { action: String(action) });

export const setDesktopAlwaysOnTop = async (enabled) =>
  invokeTauri('set_always_on_top', { enabled: Boolean(enabled) });

export const toggleDesktopAlwaysOnTop = async () => invokeTauri('toggle_always_on_top');

export const hideDesktopToTray = async () => invokeTauri('hide_to_tray');

export const setDesktopAutostart = async (enabled) =>
  invokeTauri('set_autostart', { enabled: Boolean(enabled) });

export const readDesktopClipboard = async () => {
  if (isDesktopApp()) {
    return invokeTauri('read_clipboard_text');
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
    return navigator.clipboard.readText();
  }
  throw new Error('Leitura da área de transferência indisponível neste navegador.');
};

export const writeDesktopClipboard = async (text) => {
  const value = String(text ?? '');
  if (isDesktopApp()) {
    await invokeTauri('write_clipboard_text', { text: value });
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  throw new Error('Escrita na área de transferência indisponível neste navegador.');
};

export const captureDesktopScreen = async () => invokeTauri('capture_screen_snapshot');

export const controlPcMedia = async (actionInput) => {
  const key = resolveMediaAction(actionInput);
  if (!key) {
    throw new Error(
      `Ação de controle do PC "${actionInput}" não reconhecida. Use: play_pause, next, prev, mute, volume_up, volume_down ou lock_screen.`
    );
  }
  const executed = await invokeTauri('control_pc_media', { action: key });
  return {
    action: executed,
    label: MEDIA_ACTION_LABELS[executed] || executed
  };
};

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

const subscribeTauriEvent = (eventName, onAction) => {
  const tauri = getTauriGlobal();
  if (!tauri?.event?.listen || typeof onAction !== 'function') {
    return () => {};
  }

  let unlistenFn = null;
  let disposed = false;

  tauri.event
    .listen(eventName, (event) => {
      if (!disposed && event?.payload !== undefined && event?.payload !== null) {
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

export const subscribeDesktopActions = (onAction) =>
  subscribeTauriEvent('bastian:desktop-action', onAction);

export const subscribeMiniActions = (onAction) =>
  subscribeTauriEvent('bastian:mini-action', onAction);

export const subscribeDesktopPomodoroState = (onState) =>
  subscribeTauriEvent('bastian:pomodoro-state', (raw) => {
    try {
      onState(JSON.parse(raw));
    } catch {
      /* payload inválido */
    }
  });

export const subscribeDesktopPomodoroControl = (onControl) =>
  subscribeTauriEvent('bastian:pomodoro-control', onControl);
