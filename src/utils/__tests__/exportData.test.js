import { describe, it, expect } from 'vitest';
import { transactionsToCSV, healthLogsToCSV, buildFullBackupJSON } from '../exportData';

describe('exportData utilities', () => {
  it('transactionsToCSV gera CSV com BOM UTF-8, separador ";" e escape RFC-4180', () => {
    const csv = transactionsToCSV([
      {
        date: '2026-12-30',
        description: 'Supermercado; "Centro"',
        category: 'Mercado',
        type: 'despesa',
        amount: 125.5,
        status: 'pago'
      }
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('Data;Descrição;Categoria;Tipo;Valor (R$);Status');
    expect(lines[1]).toBe('2026-12-30;"Supermercado; ""Centro""";Mercado;despesa;125,50;pago');
  });

  it('healthLogsToCSV exporta colunas de saúde e converte decimal para vírgula', () => {
    const csv = healthLogsToCSV([
      {
        created_at: '2026-12-30T12:00:00.000Z',
        type: 'peso',
        title: 'Peso',
        value: 78.4,
        unit: 'kg'
      }
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('Data/Hora;Tipo;Título;Valor;Unidade');
    expect(lines[1]).toContain(';peso;Peso;78,4;kg');
  });

  it('buildFullBackupJSON gera JSON estruturado com contadores e dados', () => {
    const raw = buildFullBackupJSON({
      transactions: [{ id: 1 }],
      agendaItems: [{ id: 2 }, { id: 3 }],
      inboxTasks: [],
      kanbanTasks: [{ id: 4 }],
      healthLogs: [],
      fichasTreino: [{ id: 'a' }]
    });

    const parsed = JSON.parse(raw);
    expect(parsed.app).toBe('Bastian');
    expect(parsed.version).toBe(1);
    expect(parsed.counts).toEqual({
      transactions: 1,
      agendaItems: 2,
      inboxTasks: 0,
      kanbanTasks: 1,
      healthLogs: 0,
      fichasTreino: 1
    });
    expect(parsed.data.agendaItems).toHaveLength(2);
  });
});
