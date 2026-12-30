import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({}),
    functions: { invoke: async () => ({ data: null, error: null }) },
    auth: { getSession: async () => ({ data: { session: null } }) }
  }
}));

import {
  MUTACOES,
  executarFerramenta,
  gerarRelatorioExecutivo
} from '../bastian/executiveTools';
import { parseTextCommand } from '../bastian/textCommands';
import { usePomodoroStore } from '../../store/usePomodoroStore';
import { useUiStore } from '../../store/useUiStore';
import { useStageStore } from '../../store/useStageStore';
import { useMemoryStore, normalizeMemoryCategory } from '../../store/useMemoryStore';

describe('Jarvis 1 — Controle do Sistema & Memória de Longo Prazo', () => {
  const ctx = { exibirMensagem: () => {} };

  beforeEach(() => {
    usePomodoroStore.getState().switchMode('foco');
    usePomodoroStore.getState().setCustomDuration(25 * 60);
    usePomodoroStore.getState().setFloatingPinned(false);
    useUiStore.getState().setPrivacyMode(false);
    useUiStore.getState().closeMemoryModal();
    useStageStore.getState().closeStage();
    useMemoryStore.getState().reset();
    useMemoryStore.setState({ storageMode: 'local' });
  });

  describe('segurança biométrica', () => {
    it('protege controlar_sistema, memorizar_fato e esquecer_fato contra voz de visitante', () => {
      expect(MUTACOES.has('controlar_sistema')).toBe(true);
      expect(MUTACOES.has('memorizar_fato')).toBe(true);
      expect(MUTACOES.has('esquecer_fato')).toBe(true);
    });
  });

  describe('controlar_sistema', () => {
    it('inicia Pomodoro com duração personalizada e fixa a pílula flutuante', async () => {
      const res = await executarFerramenta(
        'controlar_sistema',
        { acao: 'pomodoro_iniciar', modo: 'foco', minutos: 50 },
        ctx
      );
      expect(res.status).toBe('sucesso');
      expect(res.tempo_restante).toBe('50:00');
      expect(usePomodoroStore.getState().isRunning).toBe(true);
      expect(usePomodoroStore.getState().isFloatingPinned).toBe(true);

      const paused = await executarFerramenta('controlar_sistema', { acao: 'pomodoro_pausar' }, ctx);
      expect(paused.acao).toBe('pomodoro_pausado');
      expect(usePomodoroStore.getState().isRunning).toBe(false);
    });

    it('ativa, desativa e alterna o modo privacidade global', async () => {
      const on = await executarFerramenta('controlar_sistema', { acao: 'modo_privacidade', ativar: true }, ctx);
      expect(on.modo_privacidade).toBe(true);
      expect(useUiStore.getState().privacyMode).toBe(true);

      const toggled = await executarFerramenta('controlar_sistema', { acao: 'modo_privacidade' }, ctx);
      expect(toggled.modo_privacidade).toBe(false);
      expect(useUiStore.getState().privacyMode).toBe(false);
    });

    it('abre o modal de memórias e fecha o Stage', async () => {
      useStageStore.getState().openStage('clima', {}, 'Clima');
      await executarFerramenta('controlar_sistema', { acao: 'stage_fechar' }, ctx);
      expect(useStageStore.getState().isOpen).toBe(false);

      await executarFerramenta('controlar_sistema', { acao: 'abrir_memorias' }, ctx);
      expect(useUiStore.getState().memoryModalOpen).toBe(true);
    });

    it('dispara evento de navegação para rotas válidas e rejeita destino inválido', async () => {
      const res = await executarFerramenta('controlar_sistema', { acao: 'navegar', destino: 'financeiro' }, ctx);
      expect(res).toEqual({ status: 'sucesso', acao: 'navegado', path: '/financeiro' });

      await expect(
        executarFerramenta('controlar_sistema', { acao: 'navegar', destino: 'inexistente' }, ctx)
      ).rejects.toThrow();
    });
  });

  describe('memorizar_fato e esquecer_fato', () => {
    it('normaliza categorias de memória corretamente', () => {
      expect(normalizeMemoryCategory('Finanças')).toBe('financas');
      expect(normalizeMemoryCategory('Preferência')).toBe('preferencia');
      expect(normalizeMemoryCategory('Treino')).toBe('saude');
      expect(normalizeMemoryCategory('outro')).toBe('geral');
    });

    it('memoriza sem duplicar, injeta no snapshot executivo e esquece por busca', async () => {
      const r1 = await executarFerramenta(
        'memorizar_fato',
        { fato: 'Meta de reserva de emergência é R$ 15.000', categoria: 'financas' },
        ctx
      );
      expect(r1.status).toBe('sucesso');
      expect(r1.duplicado).toBe(false);

      const rDup = await executarFerramenta(
        'memorizar_fato',
        { fato: 'meta de reserva de emergencia e r$ 15.000', categoria: 'financas' },
        ctx
      );
      expect(rDup.duplicado).toBe(true);

      const snapshot = gerarRelatorioExecutivo();
      expect(snapshot.memorias_longo_prazo).toHaveLength(1);
      expect(snapshot.memorias_longo_prazo[0].fato).toContain('15.000');

      const esquecido = await executarFerramenta('esquecer_fato', { termo_ou_id: 'reserva' }, ctx);
      expect(esquecido.status).toBe('sucesso');
      expect(useMemoryStore.getState().memories).toHaveLength(0);
    });

    it('retorna ambiguo quando mais de uma memória corresponde ao termo', async () => {
      await executarFerramenta('memorizar_fato', { fato: 'Treinar ombro com carga leve', categoria: 'saude' }, ctx);
      await executarFerramenta('memorizar_fato', { fato: 'Treinar perna às quartas', categoria: 'saude' }, ctx);

      const res = await executarFerramenta('esquecer_fato', { termo_ou_id: 'treinar' }, ctx);
      expect(res.status).toBe('ambiguo');
      expect(res.candidatos).toHaveLength(2);
    });
  });

  describe('atalhos de texto no CommandPalette (Ctrl+K)', () => {
    it('interpreta comandos de memória, Pomodoro e privacidade', () => {
      expect(parseTextCommand('memorizar não marcar reuniões antes das 9h')).toMatchObject({
        toolName: 'memorizar_fato',
        args: { fato: 'não marcar reuniões antes das 9h' }
      });
      expect(parseTextCommand('esquecer reuniões')).toMatchObject({
        toolName: 'esquecer_fato',
        args: { termo_ou_id: 'reuniões' }
      });
      expect(parseTextCommand('foco 50')).toMatchObject({
        toolName: 'controlar_sistema',
        args: { acao: 'pomodoro_iniciar', modo: 'foco', minutos: 50 }
      });
      expect(parseTextCommand('pomodoro pausar')).toMatchObject({
        toolName: 'controlar_sistema',
        args: { acao: 'pomodoro_pausar' }
      });
      expect(parseTextCommand('ocultar')).toMatchObject({
        toolName: 'controlar_sistema',
        args: { acao: 'modo_privacidade', ativar: true }
      });
      expect(parseTextCommand('privacidade')).toMatchObject({
        toolName: 'controlar_sistema',
        args: { acao: 'modo_privacidade' }
      });
    });
  });
});
