import { describe, it, expect, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: {}
}));

import { calculateStoreTotals } from '../useFinanceStore';

describe('calculateStoreTotals', () => {
  it('calcula saldo em conta e carteira de investimentos corretamente', () => {
    const transactions = [
      { type: 'receita', category: 'Salário', amount: 5000, status: 'pago' },
      { type: 'despesa', category: 'Moradia', amount: 1500.55, status: 'pago' },
      { type: 'despesa', category: 'Aporte de Investimento', amount: 1000, status: 'pago' },
      // Rendimento reinvestido vai direto à carteira e NÃO entra no saldo em conta
      { type: 'receita', category: 'Rendimento de Investimento', amount: 120.45, status: 'pago' },
      // Resgate volta para o saldo em conta e sai da carteira
      { type: 'receita', category: 'Resgate de Investimento', amount: 200, status: 'pago' }
    ];

    const totals = calculateStoreTotals(transactions);

    // Saldo: 5000 - 1500.55 - 1000 + 200 = 2699.45
    expect(totals.balance).toBe(2699.45);
    // Carteira: 1000 + 120.45 - 200 = 920.45
    expect(totals.investedBalance).toBe(920.45);
  });

  it('ignora lançamentos pendentes no saldo realizado', () => {
    const transactions = [
      { type: 'receita', category: 'Freelance', amount: 800, status: 'pago' },
      { type: 'despesa', category: 'Mercado', amount: 350, status: 'pendente' },
      { type: 'receita', category: 'Salário', amount: 4000, status: 'pendente' },
      { type: 'despesa', category: 'Aporte de Investimento', amount: 500, status: 'pendente' }
    ];

    expect(calculateStoreTotals(transactions)).toEqual({
      balance: 800,
      investedBalance: 0
    });
  });

  it('trata ausência de status como pago e arredonda centavos sem erro de ponto flutuante', () => {
    const transactions = [
      { type: 'receita', category: 'Vendas', amount: 0.1 },
      { type: 'receita', category: 'Vendas', amount: 0.2 }
    ];

    expect(calculateStoreTotals(transactions)).toEqual({
      balance: 0.3,
      investedBalance: 0
    });
  });
});
