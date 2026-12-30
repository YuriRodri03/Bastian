import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { removerPushDoCelular } from '../services/pushService';
import { useFinanceStore } from './useFinanceStore';
import { useAgendaStore } from './useAgendaStore';
import { useInboxStore } from './useInboxStore';
import { useKanbanStore } from './useKanbanStore';
import { useFitnessStore } from './useFitnessStore';
import { useChatStore } from './useChatStore';
import { useStageStore } from './useStageStore';
import { usePomodoroStore } from './usePomodoroStore';
import { useMemoryStore } from './useMemoryStore';
import { useUiStore } from './useUiStore';
import { useGoogleCalendarStore } from './useGoogleCalendarStore';

let authSubscription = null;

const resetAllUserStores = () => {
  useFinanceStore.getState().reset?.();
  useAgendaStore.getState().reset?.();
  useInboxStore.getState().reset?.();
  useKanbanStore.getState().reset?.();
  useFitnessStore.getState().reset?.();
  useChatStore.getState().reset?.();
  useMemoryStore.getState().reset?.();
  useUiStore.getState().reset?.();
  useGoogleCalendarStore.getState().reset?.();
  useStageStore.getState().closeStage?.();
  usePomodoroStore.getState().resetTimer?.();
};

export const useAuthStore = create((set) => ({
  user: null,
  session: null,
  isLoading: true,

  // Inicializa checando se já existe uma sessão salva no navegador (idempotente)
  initialize: async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      set({ session, user: session?.user || null, isLoading: false });
    } catch (err) {
      console.error('Erro ao restaurar sessão:', err);
      set({ session: null, user: null, isLoading: false });
    }

    if (!authSubscription) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT' || !session) {
          resetAllUserStores();
          set({ session: null, user: null, isLoading: false });
        } else {
          set({ session, user: session.user, isLoading: false });
        }
      });
      authSubscription = subscription;
    }
  },

  signIn: async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    set({ session: data.session, user: data.user });
  },

  signUp: async (email, password) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
    set({ session: data.session, user: data.user });
  },

  signOut: async () => {
    // Remove a inscrição push ANTES de sair para que a RLS permita apagar o registro
    await removerPushDoCelular();
    try {
      await supabase.auth.signOut();
    } finally {
      resetAllUserStores();
      set({ session: null, user: null });
    }
  }
}));