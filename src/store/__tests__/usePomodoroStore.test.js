import { describe, it, expect, beforeEach } from 'vitest';
import {
  usePomodoroStore,
  formatPomodoroTime,
  computePomodoroTimeLeft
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
