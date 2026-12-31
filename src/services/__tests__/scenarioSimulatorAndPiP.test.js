// src/services/__tests__/scenarioSimulatorAndPiP.test.js
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null } })
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
      insert: vi.fn().mockResolvedValue({ data: [], error: null }),
      upsert: vi.fn().mockResolvedValue({ data: [], error: null }),
      delete: vi.fn().mockReturnThis()
    }))
  }
}));

import {
  estimarBaseMensal,
  simularCompraParcelada,
  simularInvestimento
} from '../bastian/scenarioSimulator';
import { isDocumentPiPSupported } from '../pipService';
import { parseTextCommand } from '../bastian/textCommands';

describe('J.A.R.V.I.S. Fase 1 Onda 2: Simulador Preditivo, HUD e PiP', () => {
  const sampleTxs = [
    { date: '2026-10-05', type: 'receita', amount: 4000, category: 'Salário', status: 'pago' },
    { date: '2026-10-12', type: 'despesa', amount: 2500, category: 'Moradia', status: 'pago' },
    { date: '2026-11-05', type: 'receita', amount: 4000, category: 'Salário', status: 'pago' },
    { date: '2026-11-12', type: 'despesa', amount: 2500, category: 'Moradia', status: 'pago' },
    { date: '2026-12-05', type: 'receita', amount: 4000, category: 'Salário', status: 'pago' },
    { date: '2026-12-12', type: 'despesa', amount: 2500, category: 'Moradia', status: 'pago' }
  ];

  it('estima média mensal de receitas, despesas e sobra operacional', () => {
    const base = estimarBaseMensal(sampleTxs);
    expect(base.mesesAnalisados).toBe(3);
    expect(base.mediaReceitas).toBe(4000);
    expect(base.mediaDespesas).toBe(2500);
    expect(base.sobraMensal).toBe(1500);
  });

  it('simula compra parcelada confortável e calcula impacto nas metas (Caixinhas)', () => {
    const sim = simularCompraParcelada({
      descricao: 'Notebook',
      valor: 4000,
      parcelas: 10,
      transactions: sampleTxs,
      saldoAtual: 3000,
      goals: [{ title: 'Reserva', targetAmount: 10000, currentAmount: 4000 }]
    });

    expect(sim.valorParcela).toBe(400);
    expect(sim.novaSobraMensal).toBe(1100);
    expect(sim.veredito).toBe('confortavel');
    expect(sim.serie).toHaveLength(10);
    expect(sim.metasImpactadas[0]).toEqual({
      titulo: 'Reserva',
      mesesAntes: 4,
      mesesDepois: 6
    });
  });

  it('identifica cenário de risco quando saldo projetado fica negativo', () => {
    const sim = simularCompraParcelada({
      descricao: 'Carro à vista',
      valor: 15000,
      parcelas: 1,
      transactions: sampleTxs,
      saldoAtual: 2000
    });
    expect(sim.veredito).toBe('risco');
    expect(sim.menorSaldoSimulado).toBeLessThan(0);
  });

  it('calcula juros compostos e renda passiva mensal para investimentos', () => {
    const inv = simularInvestimento({
      titulo: 'Reserva CDI',
      valorInicial: 1000,
      aporteMensal: 500,
      meses: 24,
      taxaAnual: 12
    });

    expect(inv.totalInvestido).toBe(13000);
    expect(inv.patrimonioFinal).toBeGreaterThan(14500);
    expect(inv.jurosAcumulados).toBeGreaterThan(1500);
    expect(inv.rendaPassivaMensal).toBeGreaterThan(130);
    expect(inv.serie.length).toBeGreaterThan(5);
  });

  it('reconhece atalhos de texto para Modo HUD e Diagnóstico e detecta PiP com segurança em Node', () => {
    expect(isDocumentPiPSupported()).toBe(false);
    expect(parseTextCommand('modo hud')).toMatchObject({
      toolName: 'controlar_sistema',
      args: { acao: 'abrir_hud' }
    });
    expect(parseTextCommand('status dos sistemas')).toMatchObject({
      toolName: 'controlar_sistema',
      args: { acao: 'abrir_diagnostico' }
    });
  });
});
