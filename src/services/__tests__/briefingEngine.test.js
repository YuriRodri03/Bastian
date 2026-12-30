import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({}),
    functions: { invoke: async () => ({ data: null, error: null }) },
    auth: { getSession: async () => ({ data: { session: null } }) }
  }
}));

import { gerarInsightsCruzados, sugerirProximaFicha } from '../bastian/briefingEngine';
import { executarFerramenta } from '../bastian/executiveTools';
import { parseTextCommand } from '../bastian/textCommands';
import { useStageStore } from '../../store/useStageStore';

describe('Jarvis 2 — Briefing Executivo & Insights Cruzados', () => {
  beforeEach(() => {
    useStageStore.getState().closeStage();
  });

  describe('sugerirProximaFicha', () => {
    const fichas = [
      { id: 'a', title: 'Treino A - Superior' },
      { id: 'b', title: 'Treino B - Inferior' },
      { id: 'c', title: 'Treino C - Cardio' }
    ];

    it('rotaciona para a próxima ficha a partir do último treino concluído', () => {
      const logs = [{ type: 'treino', title: 'Treino A - Superior: Supino 4x10' }];
      expect(sugerirProximaFicha(fichas, logs)?.id).toBe('b');
    });

    it('volta para a primeira ficha ao concluir a última', () => {
      const logs = [{ type: 'treino', title: 'Treino C - Cardio: Corda 20min' }];
      expect(sugerirProximaFicha(fichas, logs)?.id).toBe('a');
    });

    it('retorna null quando não há fichas cadastradas', () => {
      expect(sugerirProximaFicha([], [])).toBeNull();
    });
  });

  describe('gerarInsightsCruzados', () => {
    const todayISO = '2026-06-15';

    it('detecta contas atrasadas (crítico), contas vencendo hoje e alta de gasto por categoria', () => {
      const transactions = [
        { id: 1, type: 'despesa', status: 'pendente', amount: 250, date: '2026-06-10', description: 'Internet', category: 'Moradia' },
        { id: 2, type: 'despesa', status: 'pendente', amount: 120, date: '2026-06-15', description: 'Energia', category: 'Moradia' },
        { id: 3, type: 'despesa', status: 'pago', amount: 400, date: '2026-05-12', description: 'Mercado', category: 'Alimentação' },
        { id: 4, type: 'despesa', status: 'pago', amount: 620, date: '2026-06-12', description: 'Mercado + Delivery', category: 'Alimentação' }
      ];

      const insights = gerarInsightsCruzados({ transactions, todayISO });
      expect(insights[0].id).toBe('contas-atrasadas');
      expect(insights[0].severidade).toBe('critico');
      expect(insights.some((i) => i.id === 'contas-hoje')).toBe(true);
      expect(insights.some((i) => i.id === 'alta-categoria-gasto' && i.titulo.includes('Alimentação'))).toBe(true);
    });

    it('cruza sono baixo com carga de treino para alertar sobre recuperação', () => {
      const healthLogs = [
        { type: 'sono', value: 5.5, date: '2026-06-14' },
        { type: 'sono', value: 5.8, date: '2026-06-13' },
        { type: 'treino', title: 'Treino A', date: '2026-06-14' },
        { type: 'treino', title: 'Treino B', date: '2026-06-13' },
        { type: 'treino', title: 'Treino A', date: '2026-06-12' },
        { type: 'treino', title: 'Treino B', date: '2026-06-11' }
      ];

      const insights = gerarInsightsCruzados({ healthLogs, todayISO });
      const alerta = insights.find((i) => i.id === 'sono-vs-treino');
      expect(alerta).toBeDefined();
      expect(alerta.area).toBe('cruzado');
      expect(alerta.detalhe).toContain('4 treinos');
    });

    it('sugere treino quando sono está ótimo e há 2+ dias sem treinar', () => {
      const healthLogs = [
        { type: 'sono', value: 8, date: '2026-06-14' },
        { type: 'sono', value: 7.8, date: '2026-06-13' },
        { type: 'treino', title: 'Treino A', date: '2026-06-11' }
      ];
      const fichasTreino = [
        { id: '1', title: 'Treino A' },
        { id: '2', title: 'Treino B' }
      ];

      const insights = gerarInsightsCruzados({ healthLogs, fichasTreino, todayISO });
      const positivo = insights.find((i) => i.id === 'energia-pronta-treino');
      expect(positivo).toBeDefined();
      expect(positivo.severidade).toBe('positivo');
      expect(positivo.detalhe).toContain('Treino B');
    });

    it('alerta sobre humor baixo recente, tarefas atrasadas e dia cheio', () => {
      const healthLogs = [
        { type: 'humor', value: 2, date: '2026-06-14' },
        { type: 'humor', value: 2, date: '2026-06-13' },
        { type: 'humor', value: 2, date: '2026-06-12' }
      ];
      const inboxTasks = [{ id: 't1', title: 'Enviar artigo', date: '2026-06-10', completed: false }];
      const agendaItems = [
        { id: 'a1', title: 'Reunião 1', date: todayISO, is_completed: false },
        { id: 'a2', title: 'Reunião 2', date: todayISO, is_completed: false },
        { id: 'a3', title: 'Aula', date: todayISO, is_completed: false },
        { id: 'a4', title: 'Dentista', date: todayISO, is_completed: false }
      ];

      const insights = gerarInsightsCruzados({ healthLogs, inboxTasks, agendaItems, todayISO });
      expect(insights.some((i) => i.id === 'humor-baixo')).toBe(true);
      expect(insights.some((i) => i.id === 'inbox-atrasadas')).toBe(true);
      expect(insights.some((i) => i.id === 'dia-cheio')).toBe(true);
    });
  });

  describe('execução da tool gerar_briefing_dia e atalho de texto', () => {
    it('executa gerar_briefing_dia sem rede e abre o BastianStage no modo briefing', async () => {
      const res = await executarFerramenta(
        'gerar_briefing_dia',
        { incluir_web: false },
        { exibirMensagem: () => {} }
      );
      expect(res.status).toBe('sucesso');
      expect(res.financas).toBeDefined();
      expect(res.saude).toBeDefined();
      expect(Array.isArray(res.insights_cruzados)).toBe(true);
      expect(useStageStore.getState().isOpen).toBe(true);
      expect(useStageStore.getState().viewType).toBe('briefing');
    });

    it('reconhece atalhos de briefing no CommandPalette', () => {
      expect(parseTextCommand('briefing')).toMatchObject({ toolName: 'gerar_briefing_dia' });
      expect(parseTextCommand('meu dia')).toMatchObject({ toolName: 'gerar_briefing_dia' });
      expect(parseTextCommand('atualizar')).toMatchObject({ toolName: 'gerar_briefing_dia' });
    });
  });
});
