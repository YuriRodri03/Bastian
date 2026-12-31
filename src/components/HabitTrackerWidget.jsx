// src/components/HabitTrackerWidget.jsx
import React, { useMemo, useState } from 'react';
import { Flame, Plus, Trash2, Check, Sparkles } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useHabitStore, getHabitStreak, getLast30DaysHeatmap } from '../store/useHabitStore';
import { getLocalTodayISO } from '../store/storeHelpers';

const LEVEL_CLASSES = [
  'bg-white/[0.06] border-white/5',
  'bg-cyan-500/25 border-cyan-500/30',
  'bg-cyan-500/45 border-cyan-400/40',
  'bg-emerald-500/60 border-emerald-400/50',
  'bg-emerald-400 border-emerald-300/80 shadow-[0_0_6px_rgba(52,211,153,0.45)]'
];

export default function HabitTrackerWidget() {
  const habits = useHabitStore((s) => s.habits);
  const addHabit = useHabitStore((s) => s.addHabit);
  const addStarterPack = useHabitStore((s) => s.addStarterPack);
  const toggleHabitDay = useHabitStore((s) => s.toggleHabitDay);
  const deleteHabit = useHabitStore((s) => s.deleteHabit);

  const [newName, setNewName] = useState('');
  const todayISO = getLocalTodayISO();

  const heatmap = useMemo(() => getLast30DaysHeatmap(habits, todayISO), [habits, todayISO]);
  const doneToday = useMemo(
    () => habits.filter((h) => (h.completedDates || []).includes(todayISO)).length,
    [habits, todayISO]
  );

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addHabit({ name: newName.trim() });
    setNewName('');
    toast.success('Hábito adicionado!');
  };

  return (
    <div className="bg-gradient-to-b from-white/10 to-white/5 border border-white/10 rounded-2xl sm:rounded-3xl p-5 sm:p-6 backdrop-blur-xl shadow-2xl space-y-4">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Flame size={17} className="text-amber-400" />
            Hábitos Diários
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {habits.length > 0
              ? `${doneToday} de ${habits.length} concluídos hoje`
              : 'Construa consistência diária com streaks e heatmap'}
          </p>
        </div>

        {habits.length === 0 && (
          <button
            type="button"
            onClick={() => {
              addStarterPack();
              toast.success('Hábitos iniciais adicionados!');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-200 text-[11px] font-bold transition-colors"
          >
            <Sparkles size={12} />
            Pacote inicial
          </button>
        )}
      </div>

      {/* Formulário rápido */}
      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Novo hábito (ex: Beber 3L de água)..."
          className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/50"
        />
        <button
          type="submit"
          disabled={!newName.trim()}
          title="Adicionar hábito"
          className="p-2 bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-40 text-cyan-200 rounded-xl border border-cyan-500/35 transition-colors shrink-0"
        >
          <Plus size={15} />
        </button>
      </form>

      {/* Lista de hábitos */}
      {habits.length > 0 && (
        <div className="space-y-2">
          {habits.map((h) => {
            const isDone = (h.completedDates || []).includes(todayISO);
            const streak = getHabitStreak(h, todayISO);
            return (
              <div
                key={h.id}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-all ${
                  isDone
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-black/25 border-white/5 hover:border-white/15'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleHabitDay(h.id, todayISO)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                >
                  <span
                    className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      isDone
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'border-white/20 bg-black/40 text-transparent'
                    }`}
                  >
                    <Check size={12} strokeWidth={3} />
                  </span>
                  <span className="text-xs sm:text-sm truncate font-medium text-slate-200">
                    <span className="mr-1.5">{h.icon}</span>
                    <span className={isDone ? 'line-through text-slate-400' : 'text-slate-100'}>{h.name}</span>
                  </span>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    title="Sequência atual de dias"
                    className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                      streak > 0
                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                        : 'bg-white/5 border-white/10 text-slate-500'
                    }`}
                  >
                    <Flame size={10} /> {streak}d
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteHabit(h.id)}
                    title="Remover hábito"
                    aria-label={`Remover hábito ${h.name}`}
                    className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Heatmap dos últimos 30 dias */}
      {habits.length > 0 && (
        <div className="pt-2 border-t border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="uppercase tracking-wider font-bold">Consistência · 30 dias</span>
            <span className="font-mono">Hoje</span>
          </div>
          <div className="grid grid-cols-15 gap-1">
            {heatmap.map((cell) => (
              <div
                key={cell.date}
                title={`${cell.date}: ${cell.doneCount}/${cell.totalHabits} hábitos`}
                className={`h-3 rounded-[4px] border transition-colors ${LEVEL_CLASSES[cell.level]}`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
