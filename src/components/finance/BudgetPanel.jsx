// src/components/finance/BudgetPanel.jsx
import React, { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Target, Plus, Trash2, Repeat, CheckCircle2, AlertTriangle, AlertCircle, Loader2 } from 'lucide-react';
import {
  useBudgetStore,
  computeBudgetProgress,
  findRecurringCandidatesFromPreviousMonth
} from '../../store/useBudgetStore';
import { CATEGORIAS_DESPESA, CATEGORIA_APORTE } from '../../utils/financeUtils';
import { toBRL } from './financeShared';

const BUDGET_CATEGORIES = CATEGORIAS_DESPESA.filter((c) => c !== CATEGORIA_APORTE);

export default function BudgetPanel({
  transactions,
  filterMonth,
  filterYear,
  hideValues,
  onAddTransaction,
  onSelectCategory,
  embedded = false
}) {
  const budgets = useBudgetStore((s) => s.budgets);
  const setBudget = useBudgetStore((s) => s.setBudget);
  const removeBudget = useBudgetStore((s) => s.removeBudget);

  const [selectedCat, setSelectedCat] = useState(BUDGET_CATEGORIES[0] || 'Alimentação');
  const [limitInput, setLimitInput] = useState('');
  const [replicating, setReplicating] = useState(false);

  const monthPrefix = filterMonth === 'all' ? `${filterYear}-` : `${filterYear}-${filterMonth}`;

  const progressList = useMemo(
    () => computeBudgetProgress(transactions, budgets, monthPrefix),
    [transactions, budgets, monthPrefix]
  );

  const recurringCandidates = useMemo(() => {
    if (filterMonth === 'all') return [];
    return findRecurringCandidatesFromPreviousMonth(transactions, filterYear, filterMonth);
  }, [transactions, filterYear, filterMonth]);

  const handleSaveBudget = (e) => {
    e.preventDefault();
    const cleaned = Number(String(limitInput).replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(cleaned) || cleaned <= 0) {
      toast.error('Informe um valor válido maior que zero.');
      return;
    }
    setBudget(selectedCat, cleaned);
    setLimitInput('');
    toast.success(`Orçamento de ${selectedCat} definido para ${toBRL(cleaned)}/mês.`);
  };

  const handleReplicateRecurring = async () => {
    if (replicating || recurringCandidates.length === 0) return;
    setReplicating(true);
    try {
      let created = 0;
      for (const item of recurringCandidates) {
        await onAddTransaction(item);
        created += 1;
      }
      toast.success(`${created} ${created === 1 ? 'conta fixa replicada' : 'contas fixas replicadas'} como pendente!`);
    } catch (err) {
      toast.error(err?.message || 'Erro ao replicar contas fixas.');
    } finally {
      setReplicating(false);
    }
  };

  const formatMoney = (v) => (hideValues ? 'R$ •••••' : toBRL(v));

  return (
    <div
      className={
        embedded
          ? 'p-4 sm:p-6 space-y-4'
          : 'w-full max-w-7xl mb-6 surface-secondary rounded-2xl sm:rounded-3xl p-4 sm:p-6 backdrop-blur-xl space-y-4'
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Target className="w-4 h-4 text-cyan-400 shrink-0" />
            Metas de Orçamento &amp; Contas Fixas
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
            Defina tetos mensais por categoria — o Radar Proativo do Bastian avisa ao passar de 80%.
          </p>
        </div>

        {recurringCandidates.length > 0 && (
          <button
            type="button"
            onClick={handleReplicateRecurring}
            disabled={replicating}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 text-indigo-200 text-xs font-bold transition-all disabled:opacity-50 shrink-0"
          >
            {replicating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Repeat className="w-3.5 h-3.5" />}
            <span>
              Replicar {recurringCandidates.length}{' '}
              {recurringCandidates.length === 1 ? 'conta fixa' : 'contas fixas'} do mês anterior
            </span>
          </button>
        )}
      </div>

      {/* Formulário compacto para definir teto por categoria */}
      <form onSubmit={handleSaveBudget} className="flex flex-wrap items-center gap-2">
        <select
          value={selectedCat}
          onChange={(e) => setSelectedCat(e.target.value)}
          aria-label="Categoria do orçamento"
          className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500/50"
        >
          {BUDGET_CATEGORIES.map((cat) => (
            <option key={cat} value={cat} className="bg-slate-900 text-white">
              {cat}
            </option>
          ))}
        </select>

        <input
          type="text"
          inputMode="decimal"
          value={limitInput}
          onChange={(e) => setLimitInput(e.target.value)}
          placeholder="Teto mensal (ex: 600)"
          className="w-44 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/50"
        />

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/35 text-cyan-200 text-xs font-bold transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Definir teto
        </button>
      </form>

      {/* Barras de consumo */}
      {progressList.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {progressList.map((item) => {
            const barCls =
              item.status === 'estourado'
                ? 'bg-gradient-to-r from-rose-500 to-rose-400'
                : item.status === 'alerta'
                  ? 'bg-gradient-to-r from-amber-500 to-amber-400'
                  : 'bg-gradient-to-r from-emerald-500 to-cyan-400';

            const badgeCls =
              item.status === 'estourado'
                ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                : item.status === 'alerta'
                  ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
                  : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';

            const StatusIcon =
              item.status === 'estourado'
                ? AlertCircle
                : item.status === 'alerta'
                  ? AlertTriangle
                  : CheckCircle2;

            return (
              <div
                key={item.category}
                className="bg-black/30 border border-white/10 rounded-2xl p-3.5 space-y-2 hover:border-white/20 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCategory?.(item.category)}
                    className="text-xs font-bold text-white hover:text-cyan-300 truncate transition-colors"
                    title="Filtrar transações desta categoria"
                  >
                    {item.category}
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${badgeCls}`}>
                      <StatusIcon className="w-3 h-3" />
                      {item.pct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => removeBudget(item.category)}
                      title={`Remover teto de ${item.category}`}
                      aria-label={`Remover teto de ${item.category}`}
                      className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barCls}`}
                    style={{ width: `${Math.min(100, item.pct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>
                    {formatMoney(item.spent)} <span className="text-slate-600">/ {formatMoney(item.limit)}</span>
                  </span>
                  <span className={item.remaining < 0 ? 'text-rose-400 font-bold' : 'text-slate-300'}>
                    {item.remaining < 0
                      ? `+${formatMoney(Math.abs(item.remaining))} acima`
                      : `${formatMoney(item.remaining)} livre`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          Nenhum teto configurado ainda. Escolha uma categoria acima (ex.: Alimentação ou Contas Fixas) para monitorar seus limites.
        </p>
      )}
    </div>
  );
}
