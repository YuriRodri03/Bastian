// src/services/bastian/protocolEngine.js
// Motor de Protocolos de 1 Comando estilo J.A.R.V.I.S. (Manhã, Foco, Treino, Encerrar Dia).

import { useAgendaStore } from '../../store/useAgendaStore';
import { useInboxStore } from '../../store/useInboxStore';
import { useFitnessStore } from '../../store/useFitnessStore';
import { useHabitStore } from '../../store/useHabitStore';
import { usePomodoroStore, getTodayFocusMinutes, FOCUS_TAGS } from '../../store/usePomodoroStore';
import { useStageStore } from '../../store/useStageStore';
import { useUiStore } from '../../store/useUiStore';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import { montarBriefingDoDia } from './briefingEngine';
import { playHudProtocol } from '../hudAudio';

const getLocalISO = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const PROTOCOLS = [
  {
    id: 'manha',
    name: 'Protocolo Manhã',
    shortName: 'Manhã',
    description: 'Compila o Briefing Executivo (clima, mercado, agenda, contas e hábitos) no Stage.',
    accent: 'cyan'
  },
  {
    id: 'foco',
    name: 'Protocolo Foco',
    shortName: 'Foco',
    description: 'Ativa modo privacidade e inicia sessão Deep Work no Pomodoro automaticamente.',
    accent: 'indigo'
  },
  {
    id: 'treino',
    name: 'Protocolo Treino',
    shortName: 'Treino',
    description: 'Abre a tela de Treino e inicia o Modo Treino Guiado na próxima ficha sugerida.',
    accent: 'emerald'
  },
  {
    id: 'encerrar_dia',
    name: 'Encerrar Dia',
    shortName: 'Encerrar Dia',
    description: 'Resumo das conquistas de hoje (foco, tarefas, hábitos) + prévia de amanhã.',
    accent: 'purple'
  }
];

const normKey = (str) =>
  String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export function resolveProtocolId(input) {
  const q = normKey(input);
  if (!q) return null;
  if (/(manha|morning|bom dia|briefing|acordar)/.test(q)) return 'manha';
  if (/(foco|deep ?work|estudo|trabalhar|concentrar|pomodoro)/.test(q)) return 'foco';
  if (/(treino|academia|malhar|workout|fisico)/.test(q)) return 'treino';
  if (/(encerrar|noite|fechar dia|dormir|balanco do dia|boa noite)/.test(q)) return 'encerrar_dia';
  return null;
}

/**
 * Sugere a próxima ficha de treino alternando em relação ao último treino registrado.
 */
export function selectNextWorkoutFicha(fichasTreino = [], healthLogs = []) {
  if (!Array.isArray(fichasTreino) || fichasTreino.length === 0) return null;
  const lastWorkout = [...(healthLogs || [])]
    .filter((l) => l.type === 'treino')
    .sort((a, b) => new Date(b.created_at || b.date || 0) - new Date(a.created_at || a.date || 0))[0];

  if (!lastWorkout) return fichasTreino[0];
  const lastTitle = normKey(lastWorkout.title || '');
  const idx = fichasTreino.findIndex((f) => lastTitle.includes(normKey(f.title)));
  if (idx === -1) return fichasTreino[0];
  return fichasTreino[(idx + 1) % fichasTreino.length];
}

/**
 * Monta o relatório estruturado do Protocolo Encerrar Dia.
 */
export function buildDayWrapSummary({
  inboxTasks,
  agendaItems,
  habits,
  focusSessions,
  healthLogs,
  todayISO = getLocalISO(0),
  tomorrowISO = getLocalISO(1)
} = {}) {
  const safeInbox = inboxTasks ?? useInboxStore.getState().inboxTasks ?? [];
  const safeAgenda = agendaItems ?? useAgendaStore.getState().agendaItems ?? [];
  const safeHabits = habits ?? useHabitStore.getState().habits ?? [];
  const safeFocus = focusSessions ?? usePomodoroStore.getState().focusSessions ?? [];
  const safeHealth = healthLogs ?? useFitnessStore.getState().healthLogs ?? [];

  const todayTasks = safeInbox.filter((t) => !t.date || String(t.date).slice(0, 10) <= todayISO);
  const completedTasksToday = todayTasks.filter((t) => t.completed).length;
  const pendingTasksToday = todayTasks.filter((t) => !t.completed).slice(0, 5);

  const habitsDone = safeHabits.filter((h) => (h.completedDates || []).includes(todayISO));
  const habitsPending = safeHabits.filter((h) => !(h.completedDates || []).includes(todayISO));

  const focusMinutesToday = getTodayFocusMinutes(safeFocus, todayISO);

  const trainedToday = safeHealth.some(
    (l) => l.type === 'treino' && String(l.created_at || l.date || '').slice(0, 10) === todayISO
  );
  const loggedMoodOrSleepToday = safeHealth.some(
    (l) => (l.type === 'humor' || l.type === 'sono') && String(l.created_at || l.date || '').slice(0, 10) === todayISO
  );

  const tomorrowEvents = safeAgenda
    .filter((a) => String(a.date || '').slice(0, 10) === tomorrowISO)
    .sort((a, b) => (a.time || '24:00').localeCompare(b.time || '24:00'))
    .slice(0, 6);

  return {
    todayISO,
    tomorrowISO,
    tasks: {
      completed: completedTasksToday,
      pendingCount: todayTasks.filter((t) => !t.completed).length,
      pendingSample: pendingTasksToday.map((t) => ({ id: t.id, title: t.title }))
    },
    habits: {
      doneCount: habitsDone.length,
      totalCount: safeHabits.length,
      pendingNames: habitsPending.map((h) => h.name)
    },
    focusMinutesToday,
    trainedToday,
    loggedMoodOrSleepToday,
    tomorrowEvents: tomorrowEvents.map((e) => ({
      id: e.id,
      title: e.title,
      time: e.time || null,
      category: e.category || 'evento'
    }))
  };
}

/**
 * Executa um protocolo completo de 1 comando, coordenando múltiplos módulos do Bastian.
 */
export async function executeProtocol(rawProtocolId, options = {}) {
  const protocolId = resolveProtocolId(rawProtocolId) || rawProtocolId;
  const telemetry = useTelemetryStore.getState();

  if (protocolId === 'manha') {
    playHudProtocol();
    const briefing = await montarBriefingDoDia({ incluirWeb: options.incluirWeb !== false });
    useStageStore.getState().openStage('briefing', briefing, 'Protocolo Manhã · Briefing');
    telemetry.recordEvent({
      type: 'protocol',
      name: 'protocolo_manha',
      status: 'ok',
      summary: `Briefing compilado (${briefing.agenda_hoje.length} compromissos, ${briefing.insights_cruzados.length} insights)`
    });
    return {
      status: 'sucesso',
      protocolo: 'manha',
      mensagem: 'Protocolo Manhã ativado: Briefing Executivo exibido no Stage.',
      resumo: briefing
    };
  }

  if (protocolId === 'foco') {
    playHudProtocol();
    const minutes = Math.min(120, Math.max(5, Number(options.minutos) || 25));
    const requestedTag = String(options.tag || '').trim();
    const tag = FOCUS_TAGS.find((t) => normKey(t) === normKey(requestedTag)) || FOCUS_TAGS[0];

    if (options.privacidade !== false) {
      useUiStore.getState().setPrivacyMode(true);
    }

    const pom = usePomodoroStore.getState();
    pom.setFocusTag?.(tag);
    pom.switchMode?.('foco');
    pom.setCustomDuration?.(minutes * 60);
    if (!usePomodoroStore.getState().isRunning) {
      usePomodoroStore.getState().toggleRunning();
    }

    telemetry.recordEvent({
      type: 'protocol',
      name: 'protocolo_foco',
      status: 'ok',
      summary: `Deep Work ${minutes}min (${tag}) iniciado · Modo Privacidade ativo`
    });
    return {
      status: 'sucesso',
      protocolo: 'foco',
      minutos: minutes,
      tag,
      mensagem: `Protocolo Foco ativado: Pomodoro de ${minutes} min (${tag}) iniciado e privacidade ligada.`
    };
  }

  if (protocolId === 'treino') {
    playHudProtocol();
    const { fichasTreino, healthLogs } = useFitnessStore.getState();
    const nextFicha = selectNextWorkoutFicha(fichasTreino, healthLogs);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bastian:navigate', { detail: { path: '/treino' } }));
      if (nextFicha) {
        // Pequeno atraso para garantir que a rota /treino esteja montada antes de abrir o modal guiado
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('bastian:start-guided-workout', { detail: { fichaId: nextFicha.id } })
          );
        }, 250);
      }
    }

    telemetry.recordEvent({
      type: 'protocol',
      name: 'protocolo_treino',
      status: 'ok',
      summary: nextFicha ? `Treino Guiado aberto: ${nextFicha.title}` : 'Navegado para /treino'
    });

    return {
      status: 'sucesso',
      protocolo: 'treino',
      ficha_sugerida: nextFicha?.title || null,
      mensagem: nextFicha
        ? `Protocolo Treino ativado: abrindo Modo Guiado para "${nextFicha.title}".`
        : 'Protocolo Treino ativado: navegando para a tela de Treino.'
    };
  }

  if (protocolId === 'encerrar_dia') {
    playHudProtocol();
    const wrap = buildDayWrapSummary();
    useStageStore.getState().openStage('day_wrap', wrap, 'Protocolo Encerrar Dia');
    telemetry.recordEvent({
      type: 'protocol',
      name: 'protocolo_encerrar_dia',
      status: 'ok',
      summary: `${wrap.tasks.completed} tarefa(s), ${wrap.habits.doneCount}/${wrap.habits.totalCount} hábitos, ${wrap.focusMinutesToday}m foco`
    });
    return {
      status: 'sucesso',
      protocolo: 'encerrar_dia',
      mensagem: 'Protocolo Encerrar Dia ativado: balanço diário e agenda de amanhã exibidos no Stage.',
      resumo: wrap
    };
  }

  return {
    status: 'erro',
    mensagem: `Protocolo desconhecido: "${rawProtocolId}". Use: manha, foco, treino ou encerrar_dia.`
  };
}
