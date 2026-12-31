// src/store/useBudgetStore.js
// Orçamentos mensais por categoria + detecção inteligente de contas fixas do mês anterior.
import { create } from 'zustand';
import { CATEGORIA_APORTE, normalizeDateISO } from '../utils/financeUtils';

const BUDGET_STORAGE_KEY = 'bastian:category_budgets';

const readBudgets = () => {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(BUDGET_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const writeBudgets = (budgets) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(budgets));
  } catch {
    /* storage indisponível */
  }
};

const normDesc = (str) =>
  String(str || '')
    .split(' [')[0]
    .replace(/\(\d+\/\d+\)/g, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Calcula o consumo de cada categoria com orçamento definido em um mês (YYYY-MM).
 */
export const computeBudgetProgress = (transactions = [], budgets = {}, monthPrefix = '') => {
  const spentByCategory = {};

  (transactions || []).forEach((t) => {
    if (t.type !== 'despesa' || t.category === CATEGORIA_APORTE) return;
    const iso = t.date ? normalizeDateISO(t.date) : '';
    if (monthPrefix && !iso.startsWith(monthPrefix)) return;
    const cat = t.category || 'Outros';
    spentByCategory[cat] = (spentByCategory[cat] || 0) + (Number(t.amount) || 0);
  });

  return Object.entries(budgets || {})
    .filter(([, limit]) => Number(limit) > 0)
    .map(([category, rawLimit]) => {
      const limit = Number(rawLimit);
      const spent = Math.round((spentByCategory[category] || 0) * 100) / 100;
      const pct = Math.round((spent / limit) * 100);
      const remaining = Math.round((limit - spent) * 100) / 100;
      const status = pct >= 100 ? 'estourado' : pct >= 80 ? 'alerta' : 'ok';
      return { category, limit, spent, pct, remaining, status };
    })
    .sort((a, b) => b.pct - a.pct);
};

/**
 * Identifica contas fixas/recorrentes do mês anterior que ainda não foram lançadas no mês alvo.
 */
export const findRecurringCandidatesFromPreviousMonth = (transactions = [], targetYear, targetMonth) => {
  const y = Number(targetYear);
  const m = Number(targetMonth);
  if (!y || !m) return [];

  const targetPrefix = `${y}-${String(m).padStart(2, '0')}`;
  const prevDate = new Date(y, m - 2, 1);
  const prevPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

  const existingKeys = new Set(
    (transactions || [])
      .filter((t) => t.type === 'despesa' && normalizeDateISO(t.date || '').startsWith(targetPrefix))
      .map((t) => `${normDesc(t.description)}|${t.category || ''}`)
  );

  const RECURRING_CATS = new Set(['Contas Fixas', 'Assinaturas', 'Moradia', 'Educação', 'Saúde']);
  const seenPrev = new Set();
  const candidates = [];

  (transactions || []).forEach((t) => {
    if (t.type !== 'despesa' || t.category === CATEGORIA_APORTE) return;
    const iso = normalizeDateISO(t.date || '');
    if (!iso.startsWith(prevPrefix)) return;
    // Ignora parcelas numeradas (1/3 etc.), que já são geradas no parcelamento
    if (/\(\d+\/\d+\)/.test(String(t.description || ''))) return;
    if (!RECURRING_CATS.has(t.category)) return;

    const cleanDesc = String(t.description || '').split(' [')[0].trim();
    if (!cleanDesc) return;

    const key = `${normDesc(cleanDesc)}|${t.category || ''}`;
    if (existingKeys.has(key) || seenPrev.has(key)) return;
    seenPrev.add(key);

    const dayNum = Math.min(Number(iso.slice(8, 10)) || 10, new Date(y, m, 0).getDate());
    const nextDate = `${targetPrefix}-${String(dayNum).padStart(2, '0')}`;

    candidates.push({
      description: cleanDesc,
      amount: Number(t.amount) || 0,
      category: t.category,
      type: 'despesa',
      status: 'pendente',
      date: nextDate
    });
  });

  return candidates.sort((a, b) => a.date.localeCompare(b.date));
};

export const useBudgetStore = create((set, get) => ({
  budgets: readBudgets(),

  setBudget: (category, limit) => {
    const cleanCat = String(category || '').trim();
    const num = Number(limit);
    if (!cleanCat || !Number.isFinite(num) || num <= 0) return;
    const next = { ...get().budgets, [cleanCat]: Math.round(num * 100) / 100 };
    writeBudgets(next);
    set({ budgets: next });
  },

  removeBudget: (category) => {
    const next = { ...get().budgets };
    delete next[category];
    writeBudgets(next);
    set({ budgets: next });
  },

  setBudgets: (budgets) => {
    const safe = budgets && typeof budgets === 'object' && !Array.isArray(budgets) ? budgets : {};
    writeBudgets(safe);
    set({ budgets: safe });
  },

  resetBudgets: () => {
    writeBudgets({});
    set({ budgets: {} });
  }
}));
