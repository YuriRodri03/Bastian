import { describe, it, expect, beforeEach } from 'vitest';
import {
  usePomodoroStore,
  formatPomodoroTime,
  computePomodoroTimeLeft,
  parsePomodoroDurationInput,
  parsePomodoroControlAction
} from '../usePomodoroStore';

describe('usePomodoroStore', () => {
  beforeEach(() => {
    usePomodoroStore.setState({
      pomodoroMode: 'foco',
      focusTime: 25 * 60,
      shortBreakTime: 5 * 60,
      longBreakTime: 15 * 60,
      timeLeft: 25 * 60,
      isRunning: false,
      targetEndTime: null,
      completedCycles: 0,
      soundEnabled: false
    });
  });

  it('formata segundos em MM:SS tratando valores negativos', () => {
    expect(formatPomodoroTime(1500)).toBe('25:00');
    expect(formatPomodoroTime(65)).toBe('01:05');
    expect(formatPomodoroTime(0)).toBe('00:00');
    expect(formatPomodoroTime(-10)).toBe('00:00');
  });

  it('computePomodoroTimeLeft calcula segundos ao vivo via targetEndTime quando ativo', () => {
    const base = 1_700_000_000_000;
    expect(
      computePomodoroTimeLeft(
        { isRunning: true, timeLeft: 1500, targetEndTime: base + 125_000 },
        base
      )
    ).toBe(125);

    expect(
      computePomodoroTimeLeft(
        { isRunning: true, timeLeft: 10, targetEndTime: base - 5_000 },
        base
      )
    ).toBe(0);

    expect(
      computePomodoroTimeLeft(
        { isRunning: false, timeLeft: 900, targetEndTime: base + 125_000 },
        base
      )
    ).toBe(900);

    expect(
      computePomodoroTimeLeft({ isRunning: true, timeLeft: 420, targetEndTime: null }, base)
    ).toBe(420);
  });

  it('parsePomodoroDurationInput valida e aplica limites mínimo (1m) e máximo (180m)', () => {
    expect(parsePomodoroDurationInput('45', '30')).toBe(45 * 60 + 30);
    expect(parsePomodoroDurationInput('0', '10')).toBe(60);
    expect(parsePomodoroDurationInput('999', '00')).toBe(180 * 60);
    expect(parsePomodoroDurationInput('12', '89')).toBe(12 * 60 + 59);
  });

  it('parsePomodoroControlAction interpreta set_duration e ações válidas rejeitando payloads inválidos', () => {
    expect(parsePomodoroControlAction('set_duration:2700')).toEqual({
      type: 'set_duration',
      seconds: 2700
    });
    expect(parsePomodoroControlAction('set_duration:10')).toEqual({
      type: 'set_duration',
      seconds: 60
    });
    expect(parsePomodoroControlAction('set_duration:abc')).toBeNull();
    expect(parsePomodoroControlAction('toggle')).toEqual({ type: 'toggle' });
    expect(parsePomodoroControlAction('mode_pausa_longa')).toEqual({ type: 'mode_pausa_longa' });
    expect(parsePomodoroControlAction('comando_desconhecido')).toBeNull();
  });

  it('transita para pausa curta após 1 ciclo de foco e pausa longa no 4º ciclo', () => {
    usePomodoroStore.setState({
      isRunning: true,
      targetEndTime: Date.now() - 1000
    });

    usePomodoroStore.getState().tick();
    expect(usePomodoroStore.getState().completedCycles).toBe(1);
    expect(usePomodoroStore.getState().pomodoroMode).toBe('pausa_curta');

    // Simula conclusão do 4º ciclo de foco
    usePomodoroStore.setState({
      pomodoroMode: 'foco',
      completedCycles: 3,
      isRunning: true,
      targetEndTime: Date.now() - 1000
    });

    usePomodoroStore.getState().tick();
    expect(usePomodoroStore.getState().completedCycles).toBe(4);
    expect(usePomodoroStore.getState().pomodoroMode).toBe('pausa_longa');
  });
});
