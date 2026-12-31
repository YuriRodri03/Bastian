// src/services/realtimeSync.js
import { supabase } from '../lib/supabase';
import { useFinanceStore } from '../store/useFinanceStore';
import { useAgendaStore } from '../store/useAgendaStore';
import { useInboxStore } from '../store/useInboxStore';
import { useKanbanStore } from '../store/useKanbanStore';
import { useFitnessStore } from '../store/useFitnessStore';
import { useMemoryStore } from '../store/useMemoryStore';
import { hydratePreferencesFromCloud } from './preferencesSync';

const DEBOUNCE_MS = 400;

const TABLE_REFRESHERS = {
  transactions: () => useFinanceStore.getState().fetchTransactions?.(),
  agenda_items: () => useAgendaStore.getState().fetchAgendaItems?.(),
  inbox_tasks: () => useInboxStore.getState().fetchInboxTasks?.(),
  kanban_tasks: () => useKanbanStore.getState().fetchKanbanTasks?.(),
  health_logs: () => useFitnessStore.getState().fetchHealthLogs?.(),
  user_memories: () => useMemoryStore.getState().fetchMemories?.(),
  user_preferences: (uid) => hydratePreferencesFromCloud(uid)
};

/**
 * Abre uma assinatura Supabase Realtime para manter todos os módulos sincronizados
 * entre celular e computador sem precisar recarregar a página.
 *
 * Retorna a função de encerramento (chamar no unmount/logout).
 */
export const iniciarRealtimeSync = (userId) => {
  if (!userId || typeof supabase?.channel !== 'function') return () => {};

  const timers = new Map();

  const agendarRefresh = (table) => {
    const refresher = TABLE_REFRESHERS[table];
    if (!refresher) return;

    const existing = timers.get(table);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      timers.delete(table);
      refresher(userId);
    }, DEBOUNCE_MS);

    timers.set(table, timer);
  };

  let channel = supabase.channel(`bastian-sync-${userId}`);

  Object.keys(TABLE_REFRESHERS).forEach((table) => {
    channel = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table,
        filter: `user_id=eq.${userId}`
      },
      () => agendarRefresh(table)
    );
  });

  channel.subscribe((status) => {
    if (status === 'CHANNEL_ERROR') {
      console.warn('[Bastian Realtime] Canal indisponível; sincronização continuará sob demanda.');
    }
  });

  return () => {
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
    supabase.removeChannel(channel);
  };
};
