// src/services/preferencesSync.js
// Sincronização silenciosa na nuvem (public.user_preferences) para módulos locais:
// orçamentos mensais, metas (caixinhas), hábitos diários, sessões Pomodoro e cargas de treino.

import { supabase } from '../lib/supabase';
import { useBudgetStore } from '../store/useBudgetStore';
import { useGoalStore } from '../store/useGoalStore';
import { useHabitStore } from '../store/useHabitStore';
import { usePomodoroStore } from '../store/usePomodoroStore';
import { useWorkoutLoadStore } from '../store/useWorkoutLoadStore';

const PUSH_DEBOUNCE_MS = 1200;

let isApplyingCloud = false;
let tableUnavailable = false;
let pushTimer = null;

/**
 * Une dois arrays de objetos por id (ou fallback por chave), mantendo todos os itens únicos.
 * Se houver conflito de id, a versão com updatedAt/completedAt mais recente vence (ou cloud).
 */
export function mergeById(localList = [], cloudList = []) {
  const safeLocal = Array.isArray(localList) ? localList : [];
  const safeCloud = Array.isArray(cloudList) ? cloudList : [];
  const map = new Map();

  const keyOf = (item, idx) => item?.id || `anon-${idx}-${JSON.stringify(item)}`;

  safeLocal.forEach((item, idx) => {
    if (item && typeof item === 'object') map.set(keyOf(item, idx), item);
  });

  safeCloud.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const key = keyOf(item, idx);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      return;
    }

    // Mescla hábitos preservando a união de completedDates
    if (Array.isArray(existing.completedDates) || Array.isArray(item.completedDates)) {
      const mergedDates = Array.from(
        new Set([...(existing.completedDates || []), ...(item.completedDates || [])])
      ).sort();
      map.set(key, { ...existing, ...item, completedDates: mergedDates });
      return;
    }

    const localTs = String(existing.updatedAt || existing.completedAt || existing.createdAt || '');
    const cloudTs = String(item.updatedAt || item.completedAt || item.createdAt || '');
    map.set(key, cloudTs >= localTs ? { ...existing, ...item } : { ...item, ...existing });
  });

  return Array.from(map.values());
}

/**
 * Combina o snapshot local com o snapshot da nuvem sem perder dados criados offline.
 */
export function mergePreferencesPayload(localData = {}, cloudData = {}) {
  const localBudgets =
    localData?.budgets && typeof localData.budgets === 'object' && !Array.isArray(localData.budgets)
      ? localData.budgets
      : {};
  const cloudBudgets =
    cloudData?.budgets && typeof cloudData.budgets === 'object' && !Array.isArray(cloudData.budgets)
      ? cloudData.budgets
      : {};

  return {
    budgets: { ...localBudgets, ...cloudBudgets },
    goals: mergeById(localData?.goals, cloudData?.goals),
    habits: mergeById(localData?.habits, cloudData?.habits),
    focusSessions: mergeById(localData?.focusSessions, cloudData?.focusSessions),
    workoutLoads: mergeById(localData?.workoutLoads, cloudData?.workoutLoads)
  };
}

export function collectLocalPreferences() {
  return {
    budgets: useBudgetStore.getState().budgets || {},
    goals: useGoalStore.getState().goals || [],
    habits: useHabitStore.getState().habits || [],
    focusSessions: usePomodoroStore.getState().focusSessions || [],
    workoutLoads: useWorkoutLoadStore.getState().sessions || []
  };
}

export function applyPreferencesLocally(data = {}) {
  isApplyingCloud = true;
  try {
    if (data.budgets && typeof data.budgets === 'object') {
      useBudgetStore.getState().setBudgets(data.budgets);
    }
    if (Array.isArray(data.goals)) {
      useGoalStore.getState().setGoals(data.goals);
    }
    if (Array.isArray(data.habits)) {
      useHabitStore.getState().setHabits(data.habits);
    }
    if (Array.isArray(data.focusSessions)) {
      usePomodoroStore.getState().setFocusSessions(data.focusSessions);
    }
    if (Array.isArray(data.workoutLoads)) {
      useWorkoutLoadStore.getState().setWorkoutSessions(data.workoutLoads);
    }
  } finally {
    isApplyingCloud = false;
  }
}

const isMissingTableError = (error) => {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  const status = Number(error?.status || 0);
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    status === 404 ||
    msg.includes('user_preferences') && (msg.includes('does not exist') || msg.includes('not found') || msg.includes('schema cache'))
  );
};

export async function pushPreferencesToCloud(userId) {
  if (!userId || tableUnavailable) return false;
  try {
    const payload = collectLocalPreferences();
    const { error } = await supabase.from('user_preferences').upsert(
      {
        user_id: userId,
        data: payload,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'user_id' }
    );

    if (error) {
      if (isMissingTableError(error)) {
        tableUnavailable = true;
        return false;
      }
      console.warn('[Bastian PreferencesSync] Falha ao enviar preferências:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Bastian PreferencesSync] Erro ao salvar na nuvem:', err?.message || err);
    return false;
  }
}

export async function hydratePreferencesFromCloud(userId) {
  if (!userId || tableUnavailable) return false;
  try {
    const { data, error } = await supabase
      .from('user_preferences')
      .select('data, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        tableUnavailable = true;
        return false;
      }
      console.warn('[Bastian PreferencesSync] Falha ao buscar preferências:', error.message);
      return false;
    }

    const localData = collectLocalPreferences();
    const cloudData = data?.data && typeof data.data === 'object' ? data.data : null;

    if (!cloudData || Object.keys(cloudData).length === 0) {
      // Primeira sincronização: envia os dados locais existentes para a nuvem
      const hasLocal =
        Object.keys(localData.budgets).length > 0 ||
        localData.goals.length > 0 ||
        localData.habits.length > 0 ||
        localData.focusSessions.length > 0 ||
        localData.workoutLoads.length > 0;
      if (hasLocal) {
        await pushPreferencesToCloud(userId);
      }
      return true;
    }

    const merged = mergePreferencesPayload(localData, cloudData);
    applyPreferencesLocally(merged);

    // Se a mesclagem incorporou itens locais que não estavam na nuvem, atualiza a nuvem
    if (JSON.stringify(merged) !== JSON.stringify(mergePreferencesPayload({}, cloudData))) {
      await pushPreferencesToCloud(userId);
    }
    return true;
  } catch (err) {
    console.warn('[Bastian PreferencesSync] Erro na hidratação:', err?.message || err);
    return false;
  }
}

/**
 * Inicia sincronização bidirecional silenciosa (hidrata no login + envia alterações com debounce).
 * Retorna função de cleanup para chamar no logout/unmount.
 */
export function startPreferencesSync(userId) {
  if (!userId) return () => {};
  tableUnavailable = false;

  const schedulePush = () => {
    if (isApplyingCloud || tableUnavailable) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      pushPreferencesToCloud(userId);
    }, PUSH_DEBOUNCE_MS);
  };

  hydratePreferencesFromCloud(userId);

  const unsubs = [
    useBudgetStore.subscribe((s, prev) => {
      if (s.budgets !== prev.budgets) schedulePush();
    }),
    useGoalStore.subscribe((s, prev) => {
      if (s.goals !== prev.goals) schedulePush();
    }),
    useHabitStore.subscribe((s, prev) => {
      if (s.habits !== prev.habits) schedulePush();
    }),
    // Só sincroniza Pomodoro quando focusSessions mudar (nunca em ticks de 1s do cronômetro!)
    usePomodoroStore.subscribe((s, prev) => {
      if (s.focusSessions !== prev.focusSessions) schedulePush();
    }),
    useWorkoutLoadStore.subscribe((s, prev) => {
      if (s.sessions !== prev.sessions) schedulePush();
    })
  ];

  return () => {
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    unsubs.forEach((fn) => fn());
  };
}
