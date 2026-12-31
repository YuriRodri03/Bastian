// src/store/useMemoryStore.js
import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { useAuthStore } from './useAuthStore';

const LOCAL_FALLBACK_KEY = 'bastian:user_memories_fallback';

export const MEMORY_CATEGORIES = [
  { id: 'preferencia', label: 'Preferência' },
  { id: 'meta', label: 'Meta' },
  { id: 'saude', label: 'Saúde' },
  { id: 'financas', label: 'Finanças' },
  { id: 'rotina', label: 'Rotina' },
  { id: 'geral', label: 'Geral' }
];

const VALID_CATEGORIES = new Set(MEMORY_CATEGORIES.map((c) => c.id));

export const normalizeMemoryCategory = (raw) => {
  const clean = String(raw || 'geral')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (VALID_CATEGORIES.has(clean)) return clean;
  if (clean.includes('prefer')) return 'preferencia';
  if (clean.includes('meta') || clean.includes('objetiv')) return 'meta';
  if (clean.includes('saud') || clean.includes('trein') || clean.includes('sono')) return 'saude';
  if (clean.includes('financ') || clean.includes('dinheir') || clean.includes('gast')) return 'financas';
  if (clean.includes('rotin') || clean.includes('horar') || clean.includes('agend')) return 'rotina';
  return 'geral';
};

const normText = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const isMissingTableOrGrantError = (error) => {
  if (!error) return false;
  const code = String(error.code || '');
  const status = Number(error.status || 0);
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42501' ||
    status === 404 ||
    msg.includes('user_memories') ||
    msg.includes('permission denied')
  );
};

const isAuthTokenError = (error) => {
  if (!error) return false;
  const code = String(error.code || '');
  const status = Number(error.status || 0);
  const msg = String(error.message || '').toLowerCase();
  return (
    status === 401 ||
    code === 'PGRST301' ||
    code === 'PGRST303' ||
    msg.includes('jwt') ||
    msg.includes('unauthorized')
  );
};

const readLocalMemories = () => {
  try {
    const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalMemories = (memories) => {
  try {
    localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(memories));
  } catch {
    /* storage indisponível */
  }
};

export const useMemoryStore = create((set, get) => ({
  memories: [],
  loading: false,
  error: null,
  storageMode: 'cloud', // 'cloud' | 'local'

  fetchMemories: async ({ retryAfterRefresh = true } = {}) => {
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase
        .from('user_memories')
        .select('id, category, content, created_at, updated_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(60);

      if (error) {
        // Se o token expirou em uma aba ociosa, tenta renovar a sessão 1 vez antes de cair para o modo local
        if (retryAfterRefresh && isAuthTokenError(error) && typeof supabase.auth?.refreshSession === 'function') {
          const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
          if (!refreshErr && refreshed?.session) {
            return get().fetchMemories({ retryAfterRefresh: false });
          }
        }

        if (isMissingTableOrGrantError(error) || isAuthTokenError(error)) {
          const local = readLocalMemories();
          set({ memories: local, loading: false, storageMode: 'local', error: null });
          return;
        }
        throw error;
      }

      set({ memories: data || [], loading: false, storageMode: 'cloud', error: null });
    } catch (err) {
      console.warn('[Bastian Memory] Fallback para armazenamento local:', err?.message || err);
      const local = readLocalMemories();
      set({ memories: local, loading: false, storageMode: 'local', error: null });
    }
  },

  addMemory: async ({ content, category = 'geral' }) => {
    const cleanContent = String(content || '').trim();
    if (!cleanContent) throw new Error('Informe o fato que deseja memorizar.');

    const cleanCategory = normalizeMemoryCategory(category);
    const existing = get().memories.find((m) => normText(m.content) === normText(cleanContent));
    if (existing) {
      return { memory: existing, duplicated: true };
    }

    const userId = useAuthStore.getState().user?.id;

    if (userId && get().storageMode === 'cloud') {
      const { data, error } = await supabase
        .from('user_memories')
        .insert([{ user_id: userId, category: cleanCategory, content: cleanContent }])
        .select('id, category, content, created_at, updated_at')
        .single();

      if (!error && data) {
        set((state) => ({ memories: [data, ...state.memories].slice(0, 60), error: null }));
        return { memory: data, duplicated: false };
      }

      if (!isMissingTableOrGrantError(error) && !isAuthTokenError(error)) {
        throw new Error(error?.message || 'Não foi possível salvar a memória.');
      }
      set({ storageMode: 'local' });
    }

    // Fallback local (caso a migration SQL ainda não tenha sido aplicada no Supabase)
    const now = new Date().toISOString();
    const localMem = {
      id: `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      category: cleanCategory,
      content: cleanContent,
      created_at: now,
      updated_at: now
    };
    const next = [localMem, ...get().memories].slice(0, 60);
    writeLocalMemories(next);
    set({ memories: next, storageMode: 'local', error: null });
    return { memory: localMem, duplicated: false };
  },

  deleteMemory: async (id) => {
    const target = get().memories.find((m) => String(m.id) === String(id));
    if (!target) throw new Error('Memória não encontrada.');

    const userId = useAuthStore.getState().user?.id;

    if (userId && get().storageMode === 'cloud' && !String(target.id).startsWith('local-')) {
      const { error } = await supabase
        .from('user_memories')
        .delete()
        .eq('id', target.id)
        .eq('user_id', userId);

      if (error && !isMissingTableOrGrantError(error) && !isAuthTokenError(error)) {
        throw new Error(error.message || 'Não foi possível apagar a memória.');
      }
    }

    const next = get().memories.filter((m) => String(m.id) !== String(target.id));
    if (get().storageMode === 'local') {
      writeLocalMemories(next);
    }
    set({ memories: next });
    return target;
  },

  findMemoriesByQuery: (query) => {
    const alvo = normText(query);
    if (!alvo) return [];
    const list = get().memories;
    const byId = list.find((m) => String(m.id) === String(query));
    if (byId) return [byId];
    const exact = list.filter((m) => normText(m.content) === alvo);
    if (exact.length) return exact;
    return list.filter((m) => normText(m.content).includes(alvo) || normText(m.category).includes(alvo));
  },

  reset: () => set({ memories: [], loading: false, error: null, storageMode: 'cloud' })
}));
