import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { useAuthStore } from './useAuthStore';

const SILENT_CHAT_STORAGE_KEY = 'bastian:silent_chat_history';
const MAX_PERSISTED_MESSAGES = 30;

const readPersistedSilentMessages = () => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(SILENT_CHAT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(-MAX_PERSISTED_MESSAGES) : [];
  } catch {
    return [];
  }
};

const writePersistedSilentMessages = (messages) => {
  try {
    if (typeof localStorage === 'undefined') return;
    // Remove imagePreview (base64 pesado) ao salvar no localStorage para não estourar a cota
    const compact = (messages || []).slice(-MAX_PERSISTED_MESSAGES).map((m) => {
      if (!m?.imagePreview) return m;
      const copy = { ...m };
      delete copy.imagePreview;
      copy.hadImage = true;
      return copy;
    });
    localStorage.setItem(SILENT_CHAT_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    /* storage indisponível */
  }
};

const clearPersistedSilentMessages = () => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(SILENT_CHAT_STORAGE_KEY);
  } catch {
    /* storage indisponível */
  }
};

export const useChatStore = create((set) => ({
  mensagensRecentes: [],
  silentMessages: readPersistedSilentMessages(),

  fetchMemoria: async () => {
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    const { data } = await supabase
      .from('bastian_memory')
      .select('texto')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5); // Lembra das últimas 5 interações

    if (data) {
      set({ mensagensRecentes: data.map((d) => d.texto).reverse() });
    }
  },

  adicionarMemoria: async (texto) => {
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    // Atualiza a interface instantaneamente
    set((state) => ({
      mensagensRecentes: [...state.mensagensRecentes, texto].slice(-5)
    }));

    // Salva na nuvem silenciosamente
    await supabase.from('bastian_memory').insert([{ user_id: userId, texto }]);
  },

  appendSilentMessage: (msg) =>
    set((state) => {
      const next = [
        ...state.silentMessages,
        {
          id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          ...msg
        }
      ].slice(-40);
      writePersistedSilentMessages(next);
      return { silentMessages: next };
    }),

  clearSilentMessages: () => {
    clearPersistedSilentMessages();
    set({ silentMessages: [] });
  },

  reset: () => {
    clearPersistedSilentMessages();
    set({ mensagensRecentes: [], silentMessages: [] });
  }
}));