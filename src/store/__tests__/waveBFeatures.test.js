// src/store/__tests__/waveBFeatures.test.js
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useGoalStore, calculateGoalProjection } from '../useGoalStore';
import {
  parseAmountNumber,
  parseStatementDate,
  categorizarExtrato,
  parseBankStatement,
  markDuplicateTransactions
} from '../../utils/statementParser';
import {
  useWorkoutLoadStore,
  parseLoadKg,
  parseSetsCount,
  getTrackedExercises,
  getExerciseLoadSeries
} from '../useWorkoutLoadStore';

const createMemoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear()
  };
};

describe('Wave B: Metas Financeiras (Caixinhas)', () => {
  const origStorage = globalThis.localStorage;

  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    useGoalStore.setState({ goals: [] });
  });

  afterEach(() => {
    globalThis.localStorage = origStorage;
  });

  it('calculates percentage, remaining amount, and ETA months correctly', () => {
    const proj = calculateGoalProjection({ targetAmount: 10000, currentAmount: 2500 }, 1500);
    expect(proj.pct).toBe(25);
    expect(proj.remaining).toBe(7500);
    expect(proj.estimatedMonths).toBe(5);
    expect(proj.isCompleted).toBe(false);

    const completed = calculateGoalProjection({ targetAmount: 3000, currentAmount: 3500 }, 500);
    expect(completed.pct).toBe(100);
    expect(completed.remaining).toBe(0);
    expect(completed.estimatedMonths).toBe(0);
    expect(completed.isCompleted).toBe(true);

    const noSavings = calculateGoalProjection({ targetAmount: 1000, currentAmount: 200 }, 0);
    expect(noSavings.estimatedMonths).toBeNull();
  });

  it('adds, contributes, updates, and deletes goals cleanly', () => {
    const goal = useGoalStore.getState().addGoal({
      title: 'Reserva de Emergência',
      targetAmount: 12000,
      currentAmount: 2000,
      color: 'emerald'
    });
    expect(goal).not.toBeNull();
    expect(useGoalStore.getState().goals).toHaveLength(1);

    useGoalStore.getState().contributeGoal(goal.id, 1500);
    expect(useGoalStore.getState().goals[0].currentAmount).toBe(3500);

    // Clamp withdrawal at zero
    useGoalStore.getState().contributeGoal(goal.id, -9999);
    expect(useGoalStore.getState().goals[0].currentAmount).toBe(0);

    useGoalStore.getState().deleteGoal(goal.id);
    expect(useGoalStore.getState().goals).toHaveLength(0);
  });
});

describe('Wave B: Importador de Extratos CSV / OFX', () => {
  it('parses BR and US currency strings and dates accurately', () => {
    expect(parseAmountNumber('R$ -1.234,56')).toBe(-1234.56);
    expect(parseAmountNumber('(89,90)')).toBe(-89.9);
    expect(parseAmountNumber('2500.00')).toBe(2500);
    expect(parseStatementDate('30/12/2026')).toBe('2026-12-30');
    expect(parseStatementDate('20261230120000[-3:BRT]')).toBe('2026-12-30');
    expect(parseStatementDate('2026-12-30')).toBe('2026-12-30');
  });

  it('auto-categorizes common Brazilian bank statement entries', () => {
    expect(categorizarExtrato('IFOOD *RESTAURANTE', 'despesa')).toBe('Alimentação Fora');
    expect(categorizarExtrato('UBER *TRIP', 'despesa')).toBe('Transporte');
    expect(categorizarExtrato('ENEL CEARA ENERGIA', 'despesa')).toBe('Contas Fixas');
    expect(categorizarExtrato('SPOTIFY PREMIUM', 'despesa')).toBe('Assinaturas');
    expect(categorizarExtrato('DROGASIL FARMACIA', 'despesa')).toBe('Saúde');
    expect(categorizarExtrato('PAGAMENTO SALARIO EMPRESA', 'receita')).toBe('Salário');
  });

  it('parses OFX statement and flags duplicates against existing transactions', () => {
    const ofxSample = `
      <OFX>
        <BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261229100000[-3:BRT]
            <TRNAMT>-45.90
            <MEMO>IFOOD LANCHES
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20261230100000[-3:BRT]
            <TRNAMT>3500.00
            <MEMO>BOLSA MESTRADO CAPES
          </STMTTRN>
        </BANKTRANLIST>
      </OFX>
    `;

    const parsed = parseBankStatement(ofxSample, 'extrato.ofx');
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      date: '2026-12-29',
      amount: 45.9,
      type: 'despesa',
      category: 'Alimentação Fora'
    });
    expect(parsed[1]).toMatchObject({
      date: '2026-12-30',
      amount: 3500,
      type: 'receita',
      category: 'Bolsa/Auxílio'
    });

    const withDupes = markDuplicateTransactions(parsed, [
      { date: '2026-12-29', amount: 45.9, type: 'despesa', description: 'iFood Lanches' }
    ]);
    expect(withDupes[0].isDuplicate).toBe(true);
    expect(withDupes[0].selected).toBe(false);
    expect(withDupes[1].isDuplicate).toBe(false);
    expect(withDupes[1].selected).toBe(true);
  });

  it('parses Brazilian semicolon CSV bank statements', () => {
    const csvSample = [
      'Data;Descrição;Valor',
      '28/12/2026;Supermercado São Luiz;-215,40',
      '29/12/2026;Rendimento CDI;14,25'
    ].join('\n');

    const parsed = parseBankStatement(csvSample, 'extrato_inter.csv');
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      date: '2026-12-28',
      amount: 215.4,
      type: 'despesa',
      category: 'Mercado'
    });
    expect(parsed[1]).toMatchObject({
      date: '2026-12-29',
      amount: 14.25,
      type: 'receita',
      category: 'Rendimento em Caixa (CDI)'
    });
  });
});

describe('Wave B: Progressão de Carga & Treino Guiado', () => {
  const origStorage = globalThis.localStorage;

  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    useWorkoutLoadStore.setState({ sessions: [] });
  });

  afterEach(() => {
    globalThis.localStorage = origStorage;
  });

  it('parses load strings and sets counts properly', () => {
    expect(parseLoadKg('60kg')).toBe(60);
    expect(parseLoadKg('12,5 kg')).toBe(12.5);
    expect(parseLoadKg('20+20kg')).toBe(40);
    expect(parseLoadKg('2x15kg')).toBe(30);
    expect(parseLoadKg('Peso Corp.')).toBeNull();
    expect(parseSetsCount('4x')).toBe(4);
    expect(parseSetsCount('3 séries')).toBe(3);
  });

  it('tracks load progression series, PR, and delta across sessions', () => {
    const store = useWorkoutLoadStore.getState();
    store.logWorkoutSession({
      fichaId: 'f1',
      fichaTitle: 'Treino A',
      durationMinutes: 45,
      date: '2026-12-20',
      exercises: [
        { nome: 'Supino Reto', cargaTexto: '60kg', reps: '10', seriesFeitas: 4, seriesTotal: 4 },
        { nome: 'Flexão', cargaTexto: 'Peso Corp.', reps: '15', seriesFeitas: 3, seriesTotal: 3 }
      ]
    });
    store.logWorkoutSession({
      fichaId: 'f1',
      fichaTitle: 'Treino A',
      durationMinutes: 50,
      date: '2026-12-27',
      exercises: [
        { nome: 'Supino Reto', cargaTexto: '65kg', reps: '10', seriesFeitas: 4, seriesTotal: 4 }
      ]
    });

    const sessions = useWorkoutLoadStore.getState().sessions;
    const tracked = getTrackedExercises(sessions);
    expect(tracked).toEqual(['Supino Reto']);

    const series = getExerciseLoadSeries(sessions, 'supino reto');
    expect(series.points).toHaveLength(2);
    expect(series.maxKg).toBe(65);
    expect(series.lastKg).toBe(65);
    expect(series.deltaKg).toBe(5);
  });
});
