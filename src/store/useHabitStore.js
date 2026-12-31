// src/store/useHabitStore.js
// Rastreador de Hábitos Diários com Streaks e Heatmap de 30 dias.
import { create } from 'zustand';

const getLocalTodayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const HABITS_STORAGE_KEY = 'bastian:habits_v1';

export const STARTER_HABITS = [
  { name: 'Beber 3L de água', icon: '💧' },
  { name: 'Leitura (20 min)', icon: '📚' },
  { name: 'Estudo / Mestrado', icon: '🎓' },
  { name: 'Remédio / Suplemento', icon: '💊' }
];

const readHabits = () => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(HABITS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeHabits = (habits) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(HABITS_STORAGE_KEY, JSON.stringify(habits));
  } catch {
    /* storage indisponível */
  }
};

const normStr = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const shiftDaysISO = (iso, deltaDays) => {
  const [y, m, d] = String(iso).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

export const getHabitStreak = (habit, todayISO = getLocalTodayISO()) => {
  const set = new Set(habit?.completedDates || []);
  if (set.size === 0) return 0;
  let cursor = set.has(todayISO) ? todayISO : shiftDaysISO(todayISO, -1);
  if (!set.has(cursor)) return 0;
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = shiftDaysISO(cursor, -1);
  }
  return streak;
};

export const getLast30DaysHeatmap = (habits = [], todayISO = getLocalTodayISO()) => {
  const totalHabits = habits.length;
  const days = [];
  for (let offset = -29; offset <= 0; offset += 1) {
    const date = shiftDaysISO(todayISO, offset);
    let doneCount = 0;
    for (const h of habits) {
      if ((h.completedDates || []).includes(date)) doneCount += 1;
    }
    const ratio = totalHabits > 0 ? doneCount / totalHabits : 0;
    const level = ratio === 0 ? 0 : ratio < 0.4 ? 1 : ratio < 0.75 ? 2 : ratio < 1 ? 3 : 4;
    days.push({ date, doneCount, totalHabits, ratio, level });
  }
  return days;
};

export const useHabitStore = create((set, get) => ({
  habits: readHabits(),

  setHabits: (habits) => {
    const safe = Array.isArray(habits) ? habits : [];
    writeHabits(safe);
    set({ habits: safe });
  },

  addHabit: ({ name, icon = '✨' }) => {
    const clean = String(name || '').trim();
    if (!clean) return null;
    const existing = get().habits.find((h) => normStr(h.name) === normStr(clean));
    if (existing) return existing;

    const item = {
      id: `hab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      icon: String(icon || '✨'),
      completedDates: []
    };
    const next = [...get().habits, item];
    writeHabits(next);
    set({ habits: next });
    return item;
  },

  addStarterPack: () => {
    const current = get().habits;
    const existingNames = new Set(current.map((h) => normStr(h.name)));
    const added = [];
    for (const s of STARTER_HABITS) {
      if (!existingNames.has(normStr(s.name))) {
        added.push({
          id: `hab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: s.name,
          icon: s.icon,
          completedDates: []
        });
      }
    }
    if (added.length === 0) return;
    const next = [...current, ...added];
    writeHabits(next);
    set({ habits: next });
  },

  toggleHabitDay: (habitId, dateISO = getLocalTodayISO(), forceValue = undefined) => {
    const next = get().habits.map((h) => {
      if (h.id !== habitId) return h;
      const dates = new Set(h.completedDates || []);
      const shouldCheck = forceValue !== undefined ? Boolean(forceValue) : !dates.has(dateISO);
      if (shouldCheck) dates.add(dateISO);
      else dates.delete(dateISO);
      return { ...h, completedDates: [...dates].sort() };
    });
    writeHabits(next);
    set({ habits: next });
  },

  deleteHabit: (habitId) => {
    const next = get().habits.filter((h) => h.id !== habitId);
    writeHabits(next);
    set({ habits: next });
  },

  findHabitByQuery: (query) => {
    const q = normStr(query);
    if (!q) return null;
    const list = get().habits;
    return (
      list.find((h) => normStr(h.name) === q) ||
      list.find((h) => normStr(h.name).includes(q)) ||
      null
    );
  },

  resetHabits: () => {
    writeHabits([]);
    set({ habits: [] });
  }
}));
