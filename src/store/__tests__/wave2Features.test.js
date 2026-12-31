import { describe, it, expect, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({}),
    auth: { getSession: async () => ({ data: { session: null } }) }
  }
}));

import {
  computeBudgetProgress,
  findRecurringCandidatesFromPreviousMonth
} from '../useBudgetStore';
import {
  gerarInsightsCruzados,
  montarRevisaoSemanal,
  formatWeeklyReviewMarkdown
} from '../../services/bastian/briefingEngine';
import { searchAcrossBastian } from '../../utils/globalSearch';

describe('Wave 2 — Orçamentos, Contas Fixas, Busca Global e Revisão Semanal', () => {
  it('calcula consumo de orçamento por categoria e detecta alerta/estouro', () => {
    const txs = [
      { type: 'despesa', category: 'Alimentação', amount: 450, date: '2026-12-05' },
      { type: 'despesa', category: 'Alimentação', amount: 200, date: '2026-12-12' },
      { type: 'despesa', category: 'Lazer', amount: 170, date: '2026-12-14' },
      { type: 'despesa', category: 'Alimentação', amount: 900, date: '2026-11-10' } // outro mês
    ];

    const progress = computeBudgetProgress(
      txs,
      { Alimentação: 600, Lazer: 200 },
      '2026-12'
    );

    expect(progress[0]).toMatchObject({ category: 'Alimentação', spent: 650, pct: 108, status: 'estourado' });
    expect(progress[1]).toMatchObject({ category: 'Lazer', spent: 170, pct: 85, status: 'alerta' });

    const insights = gerarInsightsCruzados({
      transactions: txs,
      budgets: { Alimentação: 600 },
      todayISO: '2026-12-30'
    });
    expect(insights.some((i) => i.severidade === 'critico' && i.titulo.includes('Alimentação'))).toBe(true);
  });

  it('detecta contas fixas do mês anterior ainda não lançadas no mês atual e ignora parcelas', () => {
    const txs = [
      { type: 'despesa', category: 'Contas Fixas', description: 'Internet Fibra', amount: 110, date: '2026-11-10' },
      { type: 'despesa', category: 'Contas Fixas', description: 'Energia Enel', amount: 180, date: '2026-11-15' },
      { type: 'despesa', category: 'Contas Fixas', description: 'Notebook (1/3)', amount: 500, date: '2026-11-05' },
      { type: 'despesa', category: 'Contas Fixas', description: 'Internet Fibra', amount: 110, date: '2026-12-10' }
    ];

    const candidates = findRecurringCandidatesFromPreviousMonth(txs, 2026, 12);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      description: 'Energia Enel',
      amount: 180,
      date: '2026-12-15',
      status: 'pendente'
    });
  });

  it('busca unificada encontra registros em Finanças, Agenda, Treino e Memórias', () => {
    const res = searchAcrossBastian('energia', {
      transactions: [{ id: '1', description: 'Conta de Energia Enel', category: 'Contas Fixas', amount: 180, type: 'despesa', date: '2026-12-15' }],
      agendaItems: [{ id: '2', title: 'Pagar energia', date: '2026-12-16', time: '09:00' }],
      memories: [{ id: '3', content: 'Reduzir gasto de energia no verão', category: 'financas' }]
    });

    expect(res.map((r) => r.module)).toEqual(['Financeiro', 'Agenda', 'Memória']);
  });

  it('monta Revisão Semanal Executiva com comparativo de 7 dias e exporta Markdown', () => {
    const review = montarRevisaoSemanal({
      todayISO: '2026-12-30',
      transactions: [
        { type: 'despesa', category: 'Alimentação', amount: 300, date: '2026-12-28' },
        { type: 'receita', category: 'Freelance', amount: 800, date: '2026-12-27' },
        { type: 'despesa', category: 'Alimentação', amount: 200, date: '2026-12-20' }
      ],
      healthLogs: [
        { type: 'treino', title: 'Treino A', date: '2026-12-29' },
        { type: 'treino', title: 'Treino B', date: '2026-12-27' },
        { type: 'sono', value: 7.5, date: '2026-12-29' }
      ],
      inboxTasks: [
        { id: 't1', title: 'Artigo', completed: true, date: '2026-12-28' },
        { id: 't2', title: 'Revisar', completed: false, date: '2026-12-30' }
      ],
      agendaItems: [{ id: 'a1', title: 'Orientação', date: '2026-12-29' }]
    });

    expect(review.financas.despesas_semana).toBe(300);
    expect(review.financas.despesas_semana_anterior).toBe(200);
    expect(review.financas.variacao_despesas_pct).toBe(50);
    expect(review.saude.treinos_semana).toBe(2);
    expect(review.saude.media_sono_semana).toBe(7.5);
    expect(review.produtividade.tarefas_concluidas).toBe(1);

    const md = formatWeeklyReviewMarkdown(review);
    expect(md).toContain('# Revisão Semanal Executiva — Bastian');
    expect(md).toContain('Alimentação');
  });
});
