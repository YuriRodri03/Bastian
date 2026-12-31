// src/utils/lazyWithRetry.js
// Protege React.lazy() contra chunks antigos após um novo deploy na Vercel (MIME text/html ou 404).
// Faz no máximo 1 recarregamento automático a cada 15s (guardado em sessionStorage) para evitar loops.
import { lazy } from 'react';

const RELOAD_GUARD_KEY = 'bastian:chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

export const isChunkLoadError = (error) => {
  const msg = String(error?.message || error || '').toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('expected a javascript-or-wasm module script') ||
    msg.includes('loading chunk') ||
    msg.includes('loading css chunk')
  );
};

export const recoverFromStaleChunkOnce = async () => {
  if (typeof window === 'undefined') return false;
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) || 0);
    const now = Date.now();
    if (last && now - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));

    // Limpa caches antigos do Service Worker antes de recarregar para puxar o index.html novo
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('bastian-')).map((k) => window.caches.delete(k))
      );
    }
    window.location.reload();
    return true;
  } catch {
    return false;
  }
};

export const lazyWithRetry = (importer) =>
  lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      if (isChunkLoadError(error)) {
        const reloading = await recoverFromStaleChunkOnce();
        if (reloading) {
          // Mantém o Suspense aguardando enquanto o navegador recarrega para o build mais recente
          return new Promise(() => {});
        }
      }
      throw error;
    }
  });
