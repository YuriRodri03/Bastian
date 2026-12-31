// src/store/useWorkoutLoadStore.js
import { create } from 'zustand';

export const WORKOUT_LOADS_STORAGE_KEY = 'bastian:workout_loads_v1';
const MAX_SESSIONS = 240;

const getLocalTodayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const norm = (str) =>
  String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const readSessions = () => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(WORKOUT_LOADS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const persistSessions = (sessions) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(WORKOUT_LOADS_STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_SESSIONS)));
  } catch {
    /* ignore quota errors */
  }
};

/**
 * Extrai carga numérica em kg de strings livres como "60kg", "12,5 kg", "20+20kg", "2x18kg".
 * Retorna null para "Peso Corp." ou texto sem número positivo.
 */
export function parseLoadKg(cargaStr) {
  if (typeof cargaStr === 'number') return Number.isFinite(cargaStr) && cargaStr > 0 ? cargaStr : null;
  const raw = String(cargaStr || '').trim().toLowerCase();
  if (!raw || /peso\s*corp|livre|elastico|elástico/.test(raw)) return null;

  // Ex: "2x15kg" ou "2 x 12,5"
  const mult = raw.match(/(\d+)\s*x\s*(\d+(?:[.,]\d+)?)/);
  if (mult) {
    const qty = Number(mult[1]);
    const unit = Number(mult[2].replace(',', '.'));
    if (Number.isFinite(qty) && Number.isFinite(unit) && qty > 0 && unit > 0) {
      return Number((qty * unit).toFixed(1));
    }
  }

  // Ex: "20+20kg"
  const sum = raw.match(/(\d+(?:[.,]\d+)?)\s*\+\s*(\d+(?:[.,]\d+)?)/);
  if (sum) {
    const a = Number(sum[1].replace(',', '.'));
    const b = Number(sum[2].replace(',', '.'));
    if (Number.isFinite(a) && Number.isFinite(b) && a + b > 0) {
      return Number((a + b).toFixed(1));
    }
  }

  // Número simples: "45kg", "12,5", "80 kg"
  const single = raw.match(/(\d+(?:[.,]\d+)?)/);
  if (single) {
    const val = Number(single[1].replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? Number(val.toFixed(1)) : null;
  }

  return null;
}

/**
 * Extrai número de séries de strings como "4x", "3 séries", "5".
 */
export function parseSetsCount(seriesStr) {
  const m = String(seriesStr || '').match(/(\d+)/);
  const n = m ? parseInt(m[1], 10) : 3;
  if (!Number.isFinite(n) || n < 1) return 3;
  return Math.min(12, n);
}

/**
 * Retorna nomes únicos de exercícios com ao menos 1 carga numérica (> 0) registrada.
 */
export function getTrackedExercises(sessions = []) {
  const map = new Map();
  sessions.forEach((sess) => {
    (sess.exercises || []).forEach((ex) => {
      const kg = ex.cargaKg ?? parseLoadKg(ex.cargaTexto);
      if (kg && kg > 0 && ex.nome) {
        const key = norm(ex.nome);
        if (!map.has(key)) map.set(key, ex.nome.trim());
      }
    });
  });
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/**
 * Retorna a série cronológica de cargas (em kg) de um exercício específico + PR e delta.
 */
export function getExerciseLoadSeries(sessions = [], exerciseName = '') {
  const target = norm(exerciseName);
  if (!target) return { points: [], maxKg: 0, lastKg: 0, deltaKg: 0 };

  const points = [];
  const chronological = [...sessions].sort((a, b) => {
    const byDate = String(a.date || '').localeCompare(String(b.date || ''));
    if (byDate !== 0) return byDate;
    return String(a.completedAt || '').localeCompare(String(b.completedAt || ''));
  });

  chronological.forEach((sess) => {
    const matched = (sess.exercises || []).find((ex) => norm(ex.nome) === target);
    if (!matched) return;
    const kg = matched.cargaKg ?? parseLoadKg(matched.cargaTexto);
    if (!kg || kg <= 0) return;

    const iso = String(sess.date || '').slice(0, 10);
    const [, m = '', d = ''] = iso.split('-');
    points.push({
      date: iso,
      label: d && m ? `${d}/${m}` : iso,
      cargaKg: kg,
      reps: matched.reps || '',
      seriesFeitas: matched.seriesFeitas || 0,
      fichaTitle: sess.fichaTitle || ''
    });
  });

  const maxKg = points.reduce((acc, p) => Math.max(acc, p.cargaKg), 0);
  const lastKg = points.length > 0 ? points[points.length - 1].cargaKg : 0;
  const prevKg = points.length > 1 ? points[points.length - 2].cargaKg : lastKg;
  const deltaKg = Number((lastKg - prevKg).toFixed(1));

  return { points: points.slice(-16), maxKg, lastKg, deltaKg };
}

/**
 * Retorna a última carga textual registrada para um exercício (útil para pré-preencher o Treino Guiado).
 */
export function getLastLoggedLoad(sessions = [], exerciseName = '') {
  const target = norm(exerciseName);
  if (!target) return null;
  for (const sess of sessions) {
    const found = (sess.exercises || []).find((ex) => norm(ex.nome) === target && ex.cargaTexto);
    if (found) return found.cargaTexto;
  }
  return null;
}

export const useWorkoutLoadStore = create((set, get) => ({
  sessions: readSessions(),

  logWorkoutSession: ({ fichaId, fichaTitle, durationMinutes, exercises, date }) => {
    const safeExercises = (exercises || []).map((ex) => {
      const cargaTexto = String(ex.cargaTexto ?? ex.carga ?? '').trim();
      return {
        nome: String(ex.nome || '').trim(),
        cargaTexto,
        cargaKg: parseLoadKg(cargaTexto),
        reps: String(ex.reps || '').trim(),
        seriesFeitas: Number(ex.seriesFeitas) || 0,
        seriesTotal: Number(ex.seriesTotal) || 0
      };
    }).filter((ex) => ex.nome);

    const record = {
      id: `wl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      date: date || getLocalTodayISO(),
      completedAt: new Date().toISOString(),
      fichaId: fichaId || null,
      fichaTitle: String(fichaTitle || 'Treino Guiado').trim(),
      durationMinutes: Math.max(1, Number(durationMinutes) || 1),
      exercises: safeExercises
    };

    const next = [record, ...get().sessions].slice(0, MAX_SESSIONS);
    persistSessions(next);
    set({ sessions: next });
    return record;
  },

  deleteWorkoutSession: (id) => {
    const next = get().sessions.filter((s) => s.id !== id);
    persistSessions(next);
    set({ sessions: next });
  },

  setWorkoutSessions: (sessions) => {
    const safe = Array.isArray(sessions) ? sessions.slice(0, MAX_SESSIONS) : [];
    persistSessions(safe);
    set({ sessions: safe });
  }
}));
