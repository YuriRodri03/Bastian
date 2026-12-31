// src/services/__tests__/desktopBridge.test.js
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null } })
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null })
    }))
  }
}));

import {
  isDesktopApp,
  resolveLocalAppKey,
  resolveMediaAction,
  getDesktopInfo,
  openDesktopLocalApp,
  controlPcMedia,
  toggleDesktopAlwaysOnTop,
  readDesktopClipboard,
  writeDesktopClipboard,
  subscribeDesktopActions
} from '../desktopBridge';
import { parseTextCommand } from '../bastian/textCommands';

describe('Bastian Desktop (Tauri v2) — Bridge e comandos locais', () => {
  afterEach(() => {
    if (typeof globalThis.window !== 'undefined') {
      delete globalThis.window.__TAURI__;
    }
  });

  it('retorna modo web seguro quando window.__TAURI__ não existe', async () => {
    expect(isDesktopApp()).toBe(false);
    const info = await getDesktopInfo();
    expect(info.isDesktop).toBe(false);
    expect(info.platform).toBe('web');
  });

  it('resolve aliases naturais de aplicativos, pastas e mídia para chaves seguras', () => {
    expect(resolveLocalAppKey('VS Code')).toBe('vscode');
    expect(resolveLocalAppKey('Spotify')).toBe('spotify');
    expect(resolveLocalAppKey('Downloads')).toBe('downloads');
    expect(resolveLocalAppKey('Área de Trabalho')).toBe('desktop');
    expect(resolveLocalAppKey('Configurações')).toBe('settings');
    expect(resolveLocalAppKey('malware.exe')).toBeNull();

    expect(resolveMediaAction('pausar música')).toBe('play_pause');
    expect(resolveMediaAction('próxima música')).toBe('next');
    expect(resolveMediaAction('aumentar volume')).toBe('volume_up');
    expect(resolveMediaAction('bloquear pc')).toBe('lock_screen');
    expect(resolveMediaAction('acao invalida')).toBeNull();
  });

  it('invoca IPC Tauri corretamente para apps, mídia, clipboard e eventos nativos', async () => {
    let fakeClip = 'Texto copiado fora do app';
    const invoke = vi.fn(async (cmd, args) => {
      if (cmd === 'open_local_app') return args.appKey;
      if (cmd === 'control_pc_media') return args.action;
      if (cmd === 'toggle_always_on_top') return true;
      if (cmd === 'read_clipboard_text') return fakeClip;
      if (cmd === 'write_clipboard_text') {
        fakeClip = args.text;
        return null;
      }
      return null;
    });
    const unlisten = vi.fn();
    const listen = vi.fn(async (_event, cb) => {
      cb({ payload: 'voice' });
      return unlisten;
    });

    globalThis.window = globalThis.window || {};
    globalThis.window.__TAURI__ = { core: { invoke }, event: { listen } };

    expect(isDesktopApp()).toBe(true);
    const launched = await openDesktopLocalApp('VS Code');
    expect(launched).toEqual({ key: 'vscode', label: 'VS Code' });
    expect(invoke).toHaveBeenCalledWith('open_local_app', { appKey: 'vscode' });

    const media = await controlPcMedia('pausar música');
    expect(media.action).toBe('play_pause');

    expect(await readDesktopClipboard()).toBe('Texto copiado fora do app');
    await writeDesktopClipboard('Resposta do Bastian');
    expect(await readDesktopClipboard()).toBe('Resposta do Bastian');

    const pinned = await toggleDesktopAlwaysOnTop();
    expect(pinned).toBe(true);

    const received = [];
    const cleanup = subscribeDesktopActions((action) => received.push(action));
    await Promise.resolve();
    expect(received).toEqual(['voice']);
    cleanup();
    expect(unlisten).toHaveBeenCalled();
  });

  it('rejeita aplicativo fora da allowlist antes mesmo de chamar IPC', async () => {
    const invoke = vi.fn();
    globalThis.window = globalThis.window || {};
    globalThis.window.__TAURI__ = { core: { invoke } };

    await expect(openDesktopLocalApp('rm -rf /')).rejects.toThrow(/não suportado/i);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('reconhece atalhos de texto para apps, pastas, mídia e janela desktop', () => {
    expect(parseTextCommand('abrir spotify')).toMatchObject({
      toolName: 'abrir_app_pc',
      args: { app: 'spotify' }
    });
    expect(parseTextCommand('abrir downloads')).toMatchObject({
      toolName: 'abrir_app_pc',
      args: { app: 'downloads' }
    });
    expect(parseTextCommand('pausar música')).toMatchObject({
      toolName: 'controlar_pc_midia',
      args: { acao: 'play_pause' }
    });
    expect(parseTextCommand('minimizar')).toMatchObject({
      toolName: 'controlar_sistema',
      args: { acao: 'minimizar_janela' }
    });
    expect(parseTextCommand('sempre no topo')).toMatchObject({
      toolName: 'controlar_sistema',
      args: { acao: 'sempre_no_topo' }
    });
    expect(parseTextCommand('minimizar para bandeja')).toMatchObject({
      toolName: 'controlar_sistema',
      args: { acao: 'minimizar_bandeja' }
    });
  });
});
