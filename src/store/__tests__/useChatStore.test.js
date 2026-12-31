import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [] }) }) }) }),
      insert: async () => ({ error: null })
    })
  }
}));

import { useChatStore } from '../useChatStore';

const createMemoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear()
  };
};

describe('useChatStore — Persistência do Chat Silencioso', () => {
  const originalStorage = globalThis.localStorage;

  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    useChatStore.getState().clearSilentMessages();
  });

  afterEach(() => {
    globalThis.localStorage = originalStorage;
  });

  it('salva mensagens do chat silencioso no localStorage removendo base64 pesado de imagens', () => {
    useChatStore.getState().appendSilentMessage({
      role: 'user',
      text: 'Lança esse PIX',
      imagePreview: 'data:image/jpeg;base64,AAAABBBBCCCC'
    });
    useChatStore.getState().appendSilentMessage({
      role: 'assistant',
      text: 'Lançado com sucesso!',
      status: 'sucesso'
    });

    const raw = JSON.parse(globalThis.localStorage.getItem('bastian:silent_chat_history') || '[]');
    expect(raw).toHaveLength(2);
    expect(raw[0].imagePreview).toBeUndefined();
    expect(raw[0].hadImage).toBe(true);
    expect(raw[1].text).toBe('Lançado com sucesso!');
  });

  it('limpa o localStorage ao chamar clearSilentMessages', () => {
    useChatStore.getState().appendSilentMessage({ role: 'user', text: 'Oi' });
    expect(globalThis.localStorage.getItem('bastian:silent_chat_history')).not.toBeNull();

    useChatStore.getState().clearSilentMessages();
    expect(globalThis.localStorage.getItem('bastian:silent_chat_history')).toBeNull();
    expect(useChatStore.getState().silentMessages).toEqual([]);
  });
});
