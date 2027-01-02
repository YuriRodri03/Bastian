import { create } from 'zustand';

const getLocalTodayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const POMODORO_SESSIONS_KEY = 'bastian:pomodoro_sessions';
const MAX_SESSIONS = 400;

export const FOCUS_TAGS = ['Mestrado', 'Código', 'Estudo', 'Leitura', 'Geral'];

export const formatPomodoroTime = (seconds) => {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export const computePomodoroTimeLeft = (pomodoro, nowMs = Date.now()) => {
  if (pomodoro?.isRunning && Number.isFinite(pomodoro?.targetEndTime)) {
    return Math.max(0, Math.round((pomodoro.targetEndTime - nowMs) / 1000));
  }
  return Math.max(0, Number(pomodoro?.timeLeft) || 0);
};

export const MIN_POMODORO_SECONDS = 60;
export const MAX_POMODORO_SECONDS = 180 * 60;

export const parsePomodoroDurationInput = (minsInput, secsInput = '0') => {
  const mins = Math.max(0, parseInt(String(minsInput || '0').replace(/\D/g, ''), 10) || 0);
  const secs = Math.min(59, Math.max(0, parseInt(String(secsInput || '0').replace(/\D/g, ''), 10) || 0));
  const total = mins * 60 + secs;
  return Math.min(MAX_POMODORO_SECONDS, Math.max(MIN_POMODORO_SECONDS, total));
};

export const parsePomodoroControlAction = (rawAction) => {
  const action = String(rawAction || '').trim();
  if (!action) return null;

  if (action.startsWith('set_duration:')) {
    const secs = Number(action.slice('set_duration:'.length));
    if (!Number.isFinite(secs)) return null;
    const clamped = Math.min(MAX_POMODORO_SECONDS, Math.max(MIN_POMODORO_SECONDS, Math.round(secs)));
    return { type: 'set_duration', seconds: clamped };
  }

  const allowed = new Set([
    'toggle',
    'reset',
    'mode_foco',
    'mode_pausa',
    'mode_pausa_longa',
    'sync_tick',
    'request_sync'
  ]);
  return allowed.has(action) ? { type: action } : null;
};

const readSessions = () => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(POMODORO_SESSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeSessions = (sessions) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(POMODORO_SESSIONS_KEY, JSON.stringify((sessions || []).slice(-MAX_SESSIONS)));
  } catch {
    /* storage indisponível */
  }
};

const shiftDaysISO = (iso, deltaDays) => {
  const [y, m, d] = String(iso).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

export const getTodayFocusMinutes = (sessions = [], todayISO = getLocalTodayISO()) =>
  (sessions || [])
    .filter((s) => s.date === todayISO)
    .reduce((acc, s) => acc + (Number(s.minutes) || 0), 0);

export const getWeekFocusMinutes = (sessions = [], todayISO = getLocalTodayISO()) => {
  const inicio = shiftDaysISO(todayISO, -6);
  return (sessions || [])
    .filter((s) => s.date >= inicio && s.date <= todayISO)
    .reduce((acc, s) => acc + (Number(s.minutes) || 0), 0);
};

export const getFocusStreakDays = (sessions = [], todayISO = getLocalTodayISO()) => {
  const dates = new Set((sessions || []).filter((s) => (Number(s.minutes) || 0) > 0).map((s) => s.date));
  if (dates.size === 0) return 0;
  let cursor = dates.has(todayISO) ? todayISO : shiftDaysISO(todayISO, -1);
  if (!dates.has(cursor)) return 0;
  let streak = 0;
  while (dates.has(cursor)) {
    streak += 1;
    cursor = shiftDaysISO(cursor, -1);
  }
  return streak;
};

export const summarizeFocusByTag = (sessions = [], fromISO = '', toISO = '') => {
  const map = {};
  (sessions || []).forEach((s) => {
    if (fromISO && s.date < fromISO) return;
    if (toISO && s.date > toISO) return;
    const tag = s.tag || 'Geral';
    map[tag] = (map[tag] || 0) + (Number(s.minutes) || 0);
  });
  return Object.entries(map)
    .map(([tag, minutes]) => ({ tag, minutes }))
    .sort((a, b) => b.minutes - a.minutes);
};

let toastTimer = null;

// Gerador de alerta sonoro suave via Web Audio API (Zero arquivos externos)
const playNotificationSound = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // Acorde Dó Maior (C5, E5, G5, C6)

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);

      gain.gain.setValueAtTime(0.15, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.45);
    });

    // Encerra o AudioContext ao fim do acorde para evitar vazamento de instâncias no navegador
    setTimeout(() => {
      if (ctx.state !== 'closed') ctx.close().catch(() => {});
    }, 1100);
  } catch (e) {
    console.warn('Áudio bloqueado pelo navegador:', e);
  }
};

const initialSessions = readSessions();
const initialTodayCycles = initialSessions.filter((s) => s.date === getLocalTodayISO()).length;

export const usePomodoroStore = create((set, get) => ({
  pomodoroMode: 'foco', // 'foco' | 'pausa_curta' | 'pausa_longa'
  focusTag: 'Geral',
  focusSessions: initialSessions,
  focusTime: 25 * 60,
  shortBreakTime: 5 * 60,
  longBreakTime: 15 * 60,

  timeLeft: 25 * 60,
  isRunning: false,
  targetEndTime: null, // Timestamp exato para não atrasar em background
  completedCycles: initialTodayCycles,
  soundEnabled: true,

  // Controle da pílula flutuante e Toast
  isFloatingPinned: false,
  toast: { show: false, message: '' },

  showToast: (message) => {
    clearTimeout(toastTimer);
    set({ toast: { show: true, message } });
    toastTimer = setTimeout(() => {
      set({ toast: { show: false, message: '' } });
    }, 4500);
  },

  setFocusTag: (tag) => set({ focusTag: String(tag || 'Geral').trim() || 'Geral' }),
  setFocusSessions: (sessions) => {
    const safe = Array.isArray(sessions) ? sessions.slice(-MAX_SESSIONS) : [];
    writeSessions(safe);
    set({
      focusSessions: safe,
      completedCycles: safe.filter((s) => s.date === getLocalTodayISO()).length
    });
  },
  toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
  setFloatingPinned: (val) => set({ isFloatingPinned: val }),

  // Iniciar ou Pausar preservando o segundo exato onde parou!
  toggleRunning: () => {
    const { isRunning, timeLeft } = get();
    if (isRunning) {
      set({ isRunning: false, targetEndTime: null });
    } else {
      const nextTime = timeLeft > 0 ? timeLeft : get().getCurrentModeDuration();
      set({
        isRunning: true,
        timeLeft: nextTime,
        targetEndTime: Date.now() + nextTime * 1000
      });
    }
  },

  getCurrentModeDuration: () => {
    const { pomodoroMode, focusTime, shortBreakTime, longBreakTime } = get();
    if (pomodoroMode === 'foco') return focusTime;
    if (pomodoroMode === 'pausa_curta') return shortBreakTime;
    return longBreakTime;
  },

  switchMode: (mode) => {
    const { focusTime, shortBreakTime, longBreakTime } = get();
    const nextDuration =
      mode === 'foco' ? focusTime : mode === 'pausa_curta' ? shortBreakTime : longBreakTime;

    set({
      pomodoroMode: mode,
      isRunning: false,
      targetEndTime: null,
      timeLeft: nextDuration
    });
  },

  resetTimer: () => {
    const duration = get().getCurrentModeDuration();
    set({
      isRunning: false,
      targetEndTime: null,
      timeLeft: duration
    });
  },

  setCustomDuration: (totalSeconds) => {
    const safeSecs = Math.max(60, totalSeconds);
    const { pomodoroMode } = get();
    const updates = {
      timeLeft: safeSecs,
      isRunning: false,
      targetEndTime: null
    };

    if (pomodoroMode === 'foco') updates.focusTime = safeSecs;
    else if (pomodoroMode === 'pausa_curta') updates.shortBreakTime = safeSecs;
    else updates.longBreakTime = safeSecs;

    set(updates);
  },

  // Chamado a cada segundo pelo controlador global
  tick: () => {
    const {
      isRunning,
      targetEndTime,
      pomodoroMode,
      completedCycles,
      soundEnabled,
      showToast,
      focusTime,
      focusTag,
      focusSessions
    } = get();
    if (!isRunning || !targetEndTime) return;

    const remaining = Math.max(0, Math.round((targetEndTime - Date.now()) / 1000));

    if (remaining > 0) {
      set({ timeLeft: remaining });
    } else {
      // Tempo Esgotado!
      if (soundEnabled) playNotificationSound();

      if (pomodoroMode === 'foco') {
        const nextCycles = completedCycles + 1;
        const nextMode = nextCycles % 4 === 0 ? 'pausa_longa' : 'pausa_curta';
        const nextDuration = nextMode === 'pausa_longa' ? get().longBreakTime : get().shortBreakTime;

        const sessionEntry = {
          id: `pom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          date: getLocalTodayISO(),
          minutes: Math.max(1, Math.round(focusTime / 60)),
          tag: focusTag || 'Geral',
          completedAt: new Date().toISOString()
        };
        const nextSessions = [...(focusSessions || []), sessionEntry].slice(-MAX_SESSIONS);
        writeSessions(nextSessions);

        set({
          isRunning: false,
          targetEndTime: null,
          completedCycles: nextCycles,
          focusSessions: nextSessions,
          pomodoroMode: nextMode,
          timeLeft: nextDuration
        });

        showToast(
          nextMode === 'pausa_longa'
            ? `Ciclo #${nextCycles} (${sessionEntry.minutes}m · ${sessionEntry.tag}) concluído! Hora de uma Pausa Longa.`
            : `Foco #${nextCycles} (${sessionEntry.minutes}m · ${sessionEntry.tag}) concluído! Hora de uma Pausa Curta.`
        );
      } else {
        set({
          isRunning: false,
          targetEndTime: null,
          pomodoroMode: 'foco',
          timeLeft: get().focusTime
        });
        showToast('Pausa finalizada! Pronto para voltar ao foco?');
      }
    }
  }
}));