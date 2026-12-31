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
  getDesktopInfo,
  openDesktopLocalApp,
  toggleDesktopAlwaysOnTop,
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

  it('resolve aliases naturais de aplicativos locais para chaves seguras da allowlist', () => {
    expect(resolveLocalAppKey('VS Code')).toBe('vscode');
    expect(resolveLocalAppKey('Spotify')).toBe('spotify');
    expect(resolveLocalAppKey('Calculadora')).toBe('calculator');
    expect(resolveLocalAppKey('Bloco de Notas')).toBe('notepad');
    expect(resolveLocalAppKey('Configurações')).toBe('settings');
    expect(resolveLocalAppKey('malware.exe')).toBeNull();
  });

  it('invoca IPC Tauri corretamente quando rodando dentro do Bastian Desktop', async () => {
    const invoke = vi.fn(async (cmd, args) => {
      if (cmd === 'open_local_app') return args.appKey;
      if (cmd === 'toggle_always_on_top') return true;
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

  it('reconhece atalhos de texto para apps locais e janela desktop', () => {
    expect(parseTextCommand('abrir spotify')).toMatchObject({
      toolName: 'abrir_app_pc',
      args: { app: 'spotify' }
    });
    expect(parseTextCommand('abrir vs code')).toMatchObject({
      toolName: 'abrir_app_pc',
      args: { app: 'vscode' }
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
