// src/services/__tests__/jarvisProtocolsAndTelemetry.test.js
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) })
    }),
    auth: { getUser: async () => ({ data: { user: null } }) }
  }
}));

import {
  resolveProtocolId,
  selectNextWorkoutFicha,
  buildDayWrapSummary,
  executeProtocol
} from '../bastian/protocolEngine';
import { parseTextCommand } from '../bastian/textCommands';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import { usePomodoroStore } from '../../store/usePomodoroStore';
import { useUiStore } from '../../store/useUiStore';

const createMemoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear()
  };
};

describe('J.A.R.V.I.S. Fase 1: Protocolos, Telemetria e Comandos', () => {
  const origStorage = globalThis.localStorage;

  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    useTelemetryStore.setState({ logs: [] });
    useUiStore.setState({ privacyMode: false, hudSoundEnabled: false });
  });

  afterEach(() => {
    globalThis.localStorage = origStorage;
  });

  it('resolve nomes naturais para os 4 protocolos oficiais', () => {
    expect(resolveProtocolId('Protocolo Manhã')).toBe('manha');
    expect(resolveProtocolId('deep work foco')).toBe('foco');
    expect(resolveProtocolId('academia treino')).toBe('treino');
    expect(resolveProtocolId('encerrar dia')).toBe('encerrar_dia');
    expect(resolveProtocolId('qualquer coisa')).toBeNull();
  });

  it('alterna automaticamente para a próxima ficha de treino sugerida', () => {
    const fichas = [
      { id: '1', title: 'Treino A - Push' },
      { id: '2', title: 'Treino B - Pull' },
      { id: '3', title: 'Treino C - Legs' }
    ];
    expect(selectNextWorkoutFicha(fichas, [])?.id).toBe('1');
    expect(
      selectNextWorkoutFicha(fichas, [
        { type: 'treino', title: 'Treino A - Push: Supino', created_at: '2026-12-30T10:00:00Z' }
      ])?.id
    ).toBe('2');
    expect(
      selectNextWorkoutFicha(fichas, [
        { type: 'treino', title: 'Treino C - Legs: Agachamento', created_at: '2026-12-30T10:00:00Z' }
      ])?.id
    ).toBe('1');
  });

  it('interpreta comandos de protocolo via parseTextCommand', () => {
    expect(parseTextCommand('protocolo manha')?.toolName).toBe('executar_protocolo');
    expect(parseTextCommand('protocolo foco 50')).toMatchObject({
      toolName: 'executar_protocolo',
      args: { protocolo: 'foco', minutos: 50 }
    });
    expect(parseTextCommand('encerrar dia')).toMatchObject({
      toolName: 'executar_protocolo',
      args: { protocolo: 'encerrar_dia' }
    });
  });

  it('monta resumo de Encerrar Dia com foco, hábitos, tarefas e agenda de amanhã', () => {
    const wrap = buildDayWrapSummary({
      todayISO: '2026-12-30',
      tomorrowISO: '2026-12-31',
      inboxTasks: [
        { id: '1', title: 'Artigo', date: '2026-12-30', completed: true },
        { id: '2', title: 'Email', date: '2026-12-30', completed: false }
      ],
      agendaItems: [
        { id: 'a1', title: 'Reunião', date: '2026-12-31', time: '09:00' }
      ],
      habits: [
        { id: 'h1', name: 'Água', completedDates: ['2026-12-30'] },
        { id: 'h2', name: 'Leitura', completedDates: [] }
      ],
      focusSessions: [
        { id: 'p1', date: '2026-12-30', minutes: 50, tag: 'Mestrado' }
      ],
      healthLogs: [
        { type: 'treino', title: 'Treino A', created_at: '2026-12-30T18:00:00Z' }
      ]
    });

    expect(wrap.tasks.completed).toBe(1);
    expect(wrap.tasks.pendingCount).toBe(1);
    expect(wrap.habits.doneCount).toBe(1);
    expect(wrap.habits.pendingNames).toEqual(['Leitura']);
    expect(wrap.focusMinutesToday).toBe(50);
    expect(wrap.trainedToday).toBe(true);
    expect(wrap.tomorrowEvents).toHaveLength(1);
  });

  it('executa Protocolo Foco ativando privacidade, iniciando Pomodoro e gravando telemetria', async () => {
    usePomodoroStore.setState({ isRunning: false, timeLeft: 1500, focusTag: 'Geral' });
    const res = await executeProtocol('foco', { minutos: 45, tag: 'Código' });
    expect(res.status).toBe('sucesso');
    expect(useUiStore.getState().privacyMode).toBe(true);
    expect(usePomodoroStore.getState().isRunning).toBe(true);
    expect(usePomodoroStore.getState().focusTag).toBe('Código');
    expect(useTelemetryStore.getState().logs[0]?.name).toBe('protocolo_foco');
  });
});
