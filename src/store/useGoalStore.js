// src/store/useGoalStore.js
import { create } from 'zustand';

export const GOALS_STORAGE_KEY = 'bastian:finance_goals_v1';

export const GOAL_COLORS = [
  { id: 'emerald', label: 'Esmeralda', bar: 'from-emerald-500 to-teal-400', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  { id: 'cyan', label: 'Ciano', bar: 'from-cyan-500 to-blue-400', badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' },
  { id: 'indigo', label: 'Índigo', bar: 'from-indigo-500 to-purple-400', badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' },
  { id: 'amber', label: 'Âmbar', bar: 'from-amber-500 to-orange-400', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  { id: 'rose', label: 'Rosa', bar: 'from-rose-500 to-pink-400', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30' }
];

const readGoals = () => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(GOALS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const persistGoals = (goals) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goals));
  } catch {
    /* ignore storage quota */
  }
};

const uid = () => `goal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/**
 * Calcula percentual concluído, valor restante e estimativa de meses para atingir a meta
 * com base em um aporte mensal estimado.
 */
export function calculateGoalProjection(goal, monthlyContribution = 0) {
  const target = Math.max(0, Number(goal?.targetAmount) || 0);
  const current = Math.max(0, Number(goal?.currentAmount) || 0);
  const remaining = Math.max(0, Number((target - current).toFixed(2)));
  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  const isCompleted = target > 0 && current >= target;

  const monthly = Number(monthlyContribution) || 0;
  let estimatedMonths = null;
  if (isCompleted) {
    estimatedMonths = 0;
  } else if (monthly > 0 && remaining > 0) {
    estimatedMonths = Math.ceil(remaining / monthly);
  }

  return {
    target,
    current,
    remaining,
    pct,
    isCompleted,
    estimatedMonths
  };
}

export const useGoalStore = create((set, get) => ({
  goals: readGoals(),

  addGoal: ({ title, targetAmount, currentAmount = 0, color = 'emerald', deadline = '' }) => {
    const cleanTitle = String(title || '').trim();
    const target = Number(targetAmount);
    const current = Math.max(0, Number(currentAmount) || 0);
    if (!cleanTitle || !Number.isFinite(target) || target <= 0) return null;

    const now = new Date().toISOString();
    const goal = {
      id: uid(),
      title: cleanTitle,
      targetAmount: Number(target.toFixed(2)),
      currentAmount: Number(current.toFixed(2)),
      color: GOAL_COLORS.some((c) => c.id === color) ? color : 'emerald',
      deadline: String(deadline || '').trim(),
      createdAt: now,
      updatedAt: now
    };
    const next = [...get().goals, goal];
    persistGoals(next);
    set({ goals: next });
    return goal;
  },

  contributeGoal: (id, deltaAmount) => {
    const delta = Number(deltaAmount);
    if (!Number.isFinite(delta) || delta === 0) return false;
    let changed = false;
    const now = new Date().toISOString();
    const next = get().goals.map((g) => {
      if (g.id !== id) return g;
      changed = true;
      const updated = Math.max(0, Number(((Number(g.currentAmount) || 0) + delta).toFixed(2)));
      return { ...g, currentAmount: updated, updatedAt: now };
    });
    if (!changed) return false;
    persistGoals(next);
    set({ goals: next });
    return true;
  },

  updateGoal: (id, patch) => {
    const now = new Date().toISOString();
    const next = get().goals.map((g) => {
      if (g.id !== id) return g;
      const nextTarget = patch.targetAmount !== undefined ? Number(patch.targetAmount) : g.targetAmount;
      const nextCurrent = patch.currentAmount !== undefined ? Math.max(0, Number(patch.currentAmount)) : g.currentAmount;
      return {
        ...g,
        ...patch,
        title: patch.title !== undefined ? String(patch.title).trim() || g.title : g.title,
        targetAmount: Number.isFinite(nextTarget) && nextTarget > 0 ? Number(nextTarget.toFixed(2)) : g.targetAmount,
        currentAmount: Number.isFinite(nextCurrent) ? Number(nextCurrent.toFixed(2)) : g.currentAmount,
        updatedAt: now
      };
    });
    persistGoals(next);
    set({ goals: next });
  },

  deleteGoal: (id) => {
    const next = get().goals.filter((g) => g.id !== id);
    persistGoals(next);
    set({ goals: next });
  },

  setGoals: (goals) => {
    const safe = Array.isArray(goals) ? goals : [];
    persistGoals(safe);
    set({ goals: safe });
  }
}));
