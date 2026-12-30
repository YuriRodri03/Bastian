// src/components/finance/financeShared.js
export const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const toBRL = (v) => BRL.format(Number(v) || 0);

// Soma em centavos para evitar erros de ponto flutuante (0.1 + 0.2)
export const sumCents = (items) =>
  items.reduce((acc, i) => acc + Math.round((Number(i.valor) || 0) * 100), 0);

export const labelCls = 'block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wide';
export const inputCls =
  'w-full bg-black/40 border border-white/10 rounded-xl p-3 text-base sm:text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-transparent transition-all';
