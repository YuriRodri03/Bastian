// src/utils/__tests__/restoreBackupAndSync.test.js
import { describe, it, expect, vi } from 'vitest';
import { parseAndValidateBackupJSON, restoreBackupPayload } from '../restoreBackup';

// Testa mergePreferencesPayload / mergeById sem depender de supabase client usando mock leve
vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      upsert: async () => ({ error: null })
    })
  }
}));

import { mergePreferencesPayload, mergeById } from '../../services/preferencesSync';

describe('Wave C: Restauração de Backup JSON', () => {
  it('rejeita JSON malformado ou que não pertence ao Bastian', () => {
    expect(() => parseAndValidateBackupJSON('{broken')).toThrow(/JSON válido/i);
    expect(() => parseAndValidateBackupJSON(JSON.stringify({ app: 'Outro', data: {} }))).toThrow(/Bastian/i);
  });

  it('valida backups v1 e v2 e restaura sem duplicar registros já existentes', async () => {
    const backupText = JSON.stringify({
      app: 'Bastian',
      version: 2,
      exportedAt: '2026-12-30T12:00:00.000Z',
      data: {
        transactions: [
          { date: '2026-12-30', description: 'Almoço', amount: 42.5, type: 'despesa', category: 'Alimentação Fora' },
          { date: '2026-12-29', description: 'Supermercado', amount: 180, type: 'despesa', category: 'Mercado' }
        ],
        agendaItems: [
          { date: '2026-12-31', time: '09:00', title: 'Médico', category: 'evento' }
        ],
        inboxTasks: [{ title: 'Enviar artigo', date: '2026-12-31' }],
        kanbanTasks: [{ title: 'Refatorar API', status: 'in-progress' }],
        healthLogs: [{ type: 'peso', title: 'Peso', value: 78.2, unit: 'kg', created_at: '2026-12-30T10:00:00Z' }],
        fichasTreino: [{ title: 'Treino D - Core', exercicios: [] }],
        budgets: { Mercado: 900 },
        goals: [{ id: 'g1', title: 'Reserva', targetAmount: 10000, currentAmount: 3000 }],
        habits: [{ id: 'h1', name: 'Água 3L', completedDates: ['2026-12-30'] }]
      }
    });

    const parsed = parseAndValidateBackupJSON(backupText);
    expect(parsed.version).toBe(2);

    const addedTx = [];
    const addedAgenda = [];
    const addedInbox = [];
    const addedKanban = [];
    const addedHealth = [];
    const addedFichas = [];
    let savedBudgets = {};
    let savedGoals = [];
    let savedHabits = [];

    const result = await restoreBackupPayload(parsed, {
      financeStore: {
        // Já existe "Almoço" — deve pular esta e importar apenas "Supermercado"
        transactions: [{ date: '2026-12-30', description: 'Almoço', amount: 42.5, type: 'despesa' }],
        addTransaction: async (t) => addedTx.push(t)
      },
      agendaStore: {
        agendaItems: [],
        addAgendaItem: async (a) => addedAgenda.push(a)
      },
      inboxStore: {
        inboxTasks: [],
        addInboxTask: async (list) => addedInbox.push(...list)
      },
      kanbanStore: {
        tasks: [],
        addTask: async (list) => addedKanban.push(...list)
      },
      fitnessStore: {
        healthLogs: [],
        fichasTreino: [],
        addHealthLog: async (...args) => addedHealth.push(args),
        addFichaTreino: (title, exs) => addedFichas.push({ title, exs })
      },
      budgetStore: {
        budgets: { Lazer: 300 },
        setBudgets: (b) => { savedBudgets = b; }
      },
      goalStore: {
        goals: [],
        setGoals: (g) => { savedGoals = g; }
      },
      habitStore: {
        habits: [],
        setHabits: (h) => { savedHabits = h; }
      }
    });

    expect(result.restored.transactions).toBe(1);
    expect(result.skipped.transactions).toBe(1);
    expect(addedTx).toHaveLength(1);
    expect(addedTx[0].description).toBe('Supermercado');
    expect(addedAgenda).toHaveLength(1);
    expect(addedInbox).toHaveLength(1);
    expect(addedKanban).toHaveLength(1);
    expect(addedHealth).toHaveLength(1);
    expect(addedFichas).toHaveLength(1);
    expect(savedBudgets).toEqual({ Lazer: 300, Mercado: 900 });
    expect(savedGoals).toHaveLength(1);
    expect(savedHabits).toHaveLength(1);
  });
});

describe('Wave C: Cloud Preferences Sync Merge', () => {
  it('mescla hábitos unindo completedDates e preserva itens únicos offline + nuvem', () => {
    const mergedHabits = mergeById(
      [{ id: 'h1', name: 'Água', completedDates: ['2026-12-28', '2026-12-29'] }],
      [
        { id: 'h1', name: 'Água', completedDates: ['2026-12-29', '2026-12-30'] },
        { id: 'h2', name: 'Leitura', completedDates: ['2026-12-30'] }
      ]
    );

    expect(mergedHabits).toHaveLength(2);
    expect(mergedHabits[0].completedDates).toEqual(['2026-12-28', '2026-12-29', '2026-12-30']);

    const merged = mergePreferencesPayload(
      {
        budgets: { Mercado: 700, Transporte: 250 },
        goals: [{ id: 'g1', title: 'Local', currentAmount: 100, updatedAt: '2026-12-30T15:00:00Z' }]
      },
      {
        budgets: { Mercado: 850 },
        goals: [
          { id: 'g1', title: 'Local', currentAmount: 50, updatedAt: '2026-12-30T10:00:00Z' },
          { id: 'g2', title: 'Cloud', currentAmount: 500, updatedAt: '2026-12-30T12:00:00Z' }
        ]
      }
    );

    expect(merged.budgets).toEqual({ Mercado: 850, Transporte: 250 });
    expect(merged.goals).toHaveLength(2);
    // g1 local tinha updatedAt mais recente, então currentAmount = 100 prevalece
    expect(merged.goals.find((g) => g.id === 'g1').currentAmount).toBe(100);
  });
});
