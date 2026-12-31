import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  usePomodoroStore,
  getTodayFocusMinutes,
  getWeekFocusMinutes,
  getFocusStreakDays,
  summarizeFocusByTag
} from '../usePomodoroStore';
import {
  useHabitStore,
  getHabitStreak,
  getLast30DaysHeatmap
} from '../useHabitStore';

const createMemoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear()
  };
};

describe('Wave A — Deep Work Analytics (Pomodoro) e Hábitos Diários', () => {
  const originalStorage = globalThis.localStorage;

  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    usePomodoroStore.getState().setFocusSessions([]);
    useHabitStore.getState().resetHabits();
  });

  afterEach(() => {
    globalThis.localStorage = originalStorage;
  });

  it('calcula minutos hoje, na semana, streak e resumo por tag no Deep Work', () => {
    const sessions = [
      { id: '1', date: '2026-12-30', minutes: 50, tag: 'Mestrado' },
      { id: '2', date: '2026-12-30', minutes: 25, tag: 'Código' },
      { id: '3', date: '2026-12-29', minutes: 50, tag: 'Mestrado' },
      { id: '4', date: '2026-12-28', minutes: 25, tag: 'Leitura' },
      { id: '5', date: '2026-12-15', minutes: 40, tag: 'Geral' }
    ];

    expect(getTodayFocusMinutes(sessions, '2026-12-30')).toBe(75);
    expect(getWeekFocusMinutes(sessions, '2026-12-30')).toBe(150);
    expect(getFocusStreakDays(sessions, '2026-12-30')).toBe(3);
    expect(summarizeFocusByTag(sessions, '2026-12-24', '2026-12-30')[0]).toEqual({
      tag: 'Mestrado',
      minutes: 100
    });
  });

  it('gerencia hábitos, streaks consecutivos e heatmap de 30 dias', () => {
    const hab = useHabitStore.getState().addHabit({ name: 'Beber 3L de água', icon: '💧' });
    useHabitStore.getState().toggleHabitDay(hab.id, '2026-12-28', true);
    useHabitStore.getState().toggleHabitDay(hab.id, '2026-12-29', true);
    useHabitStore.getState().toggleHabitDay(hab.id, '2026-12-30', true);

    const updated = useHabitStore.getState().findHabitByQuery('agua');
    expect(updated).not.toBeNull();
    expect(getHabitStreak(updated, '2026-12-30')).toBe(3);

    const heatmap = getLast30DaysHeatmap(useHabitStore.getState().habits, '2026-12-30');
    expect(heatmap).toHaveLength(30);
    expect(heatmap[29]).toMatchObject({ date: '2026-12-30', doneCount: 1, totalHabits: 1, level: 4 });
  });
});
