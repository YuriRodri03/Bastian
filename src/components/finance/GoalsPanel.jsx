// src/components/finance/GoalsPanel.jsx
import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import { PiggyBank, Plus, Trash2, CheckCircle2, Clock, ArrowUpRight, X } from 'lucide-react';
import {
  useGoalStore,
  GOAL_COLORS,
  calculateGoalProjection
} from '../../store/useGoalStore';
import { toBRL } from './financeShared';

const parseBRNumber = (raw) => {
  const cleaned = String(raw || '').trim().replace(/\./g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
};

export default function GoalsPanel({ hideValues, monthlyContribution = 0, embedded = false }) {
  const goals = useGoalStore((s) => s.goals);
  const addGoal = useGoalStore((s) => s.addGoal);
  const contributeGoal = useGoalStore((s) => s.contributeGoal);
  const deleteGoal = useGoalStore((s) => s.deleteGoal);

  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [currentInput, setCurrentInput] = useState('');
  const [color, setColor] = useState('emerald');

  // Input de aporte inline por meta
  const [contribValues, setContribValues] = useState({});

  const formatMoney = (v) => (hideValues ? 'R$ •••••' : toBRL(v));
  const safeMonthly = Math.max(0, Number(monthlyContribution) || 0);

  const handleCreateGoal = (e) => {
    e.preventDefault();
    const target = parseBRNumber(targetInput);
    const current = currentInput.trim() ? parseBRNumber(currentInput) : 0;

    if (!title.trim()) {
      toast.error('Informe o nome da meta.');
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      toast.error('Informe um valor alvo maior que zero.');
      return;
    }
    if (!Number.isFinite(current) || current < 0) {
      toast.error('O valor atual não pode ser negativo.');
      return;
    }

    const created = addGoal({
      title: title.trim(),
      targetAmount: target,
      currentAmount: current,
      color
    });
    if (created) {
      toast.success(`Meta "${created.title}" criada!`);
      setTitle('');
      setTargetInput('');
      setCurrentInput('');
      setColor('emerald');
      setIsAdding(false);
    }
  };

  const handleContribute = (goal, sign = 1) => {
    const raw = contribValues[goal.id];
    const val = parseBRNumber(raw);
    if (!Number.isFinite(val) || val <= 0) {
      toast.error('Digite um valor de aporte maior que zero.');
      return;
    }
    contributeGoal(goal.id, val * sign);
    setContribValues((prev) => ({ ...prev, [goal.id]: '' }));
    toast.success(
      sign > 0
        ? `+${toBRL(val)} aportado em "${goal.title}"!`
        : `${toBRL(val)} retirado de "${goal.title}".`
    );
  };

  const totalSaved = goals.reduce((acc, g) => acc + (Number(g.currentAmount) || 0), 0);
  const totalTarget = goals.reduce((acc, g) => acc + (Number(g.targetAmount) || 0), 0);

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
            <PiggyBank className="w-4 h-4 text-emerald-400 shrink-0" />
            Metas Financeiras (Caixinhas)
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
            Acompanhe objetivos como reserva de emergência, viagens ou upgrades com projeção automática em meses.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {goals.length > 0 && (
            <span className="text-[11px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1.5 rounded-xl">
              {formatMoney(totalSaved)} / {formatMoney(totalTarget)}
            </span>
          )}
          <button
            type="button"
            onClick={() => setIsAdding((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-xs font-bold transition-all"
          >
            {isAdding ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{isAdding ? 'Fechar' : 'Nova Meta'}</span>
          </button>
        </div>
      </div>

      {isAdding && (
        <form
          onSubmit={handleCreateGoal}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3.5 rounded-2xl bg-black/30 border border-emerald-500/25"
        >
          <input
            type="text"
            aria-label="Nome da meta"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Reserva 6 meses, Notebook, Viagem..."
            className="sm:col-span-4 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/50"
          />
          <input
            type="text"
            inputMode="decimal"
            aria-label="Valor alvo da meta"
            value={targetInput}
            onChange={(e) => setTargetInput(e.target.value)}
            placeholder="Alvo (ex: 10000)"
            className="sm:col-span-3 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500/50"
          />
          <input
            type="text"
            inputMode="decimal"
            aria-label="Valor já guardado"
            value={currentInput}
            onChange={(e) => setCurrentInput(e.target.value)}
            placeholder="Já guardado (opcional)"
            className="sm:col-span-2 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500/50"
          />
          <select
            aria-label="Cor da meta"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="sm:col-span-1 bg-black/40 border border-white/10 rounded-xl px-2 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/50"
          >
            {GOAL_COLORS.map((c) => (
              <option key={c.id} value={c.id} className="bg-slate-900">
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all"
          >
            <Plus className="w-3.5 h-3.5" /> Criar
          </button>
        </form>
      )}

      {goals.length === 0 ? (
        <div className="text-center py-5 px-4 rounded-2xl border border-dashed border-white/10 text-xs text-slate-500">
          Nenhuma caixinha criada ainda. Clique em <strong className="text-emerald-300">Nova Meta</strong> para acompanhar seus objetivos financeiros.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {goals.map((goal) => {
            const palette = GOAL_COLORS.find((c) => c.id === goal.color) || GOAL_COLORS[0];
            const proj = calculateGoalProjection(goal, safeMonthly);

            return (
              <div
                key={goal.id}
                className="p-4 rounded-2xl bg-black/30 border border-white/10 hover:border-white/20 transition-all flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        {proj.isCompleted && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                        <span className="truncate">{goal.title}</span>
                      </h3>
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                        {formatMoney(proj.current)} <span className="text-slate-600">de</span> {formatMoney(proj.target)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg border ${palette.badge}`}>
                        {proj.pct}%
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          deleteGoal(goal.id);
                          toast.success(`Meta "${goal.title}" removida.`);
                        }}
                        aria-label={`Remover meta ${goal.title}`}
                        title="Remover meta"
                        className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Barra de progresso */}
                  <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${palette.bar} transition-all duration-500`}
                      style={{ width: `${proj.pct}%` }}
                    />
                  </div>

                  {/* Projeção em meses */}
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2">
                    {proj.isCompleted ? (
                      <span className="text-emerald-300 font-semibold">Meta concluída!</span>
                    ) : (
                      <>
                        <span>Faltam {formatMoney(proj.remaining)}</span>
                        <span className="inline-flex items-center gap-1 text-slate-300 font-medium">
                          <Clock className="w-3 h-3 text-cyan-400" />
                          {proj.estimatedMonths !== null
                            ? `~${proj.estimatedMonths} ${proj.estimatedMonths === 1 ? 'mês' : 'meses'}`
                            : 'Sem saldo positivo'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Aporte rápido */}
                <div className="flex items-center gap-1.5 pt-2 border-t border-white/5">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Valor do aporte em ${goal.title}`}
                    value={contribValues[goal.id] ?? ''}
                    onChange={(e) => setContribValues((prev) => ({ ...prev, [goal.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleContribute(goal, 1);
                      }
                    }}
                    placeholder="Aportar R$"
                    className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500/50"
                  />
                  <button
                    type="button"
                    onClick={() => handleContribute(goal, 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold transition-all shrink-0"
                  >
                    <ArrowUpRight className="w-3 h-3" /> +Aporte
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
