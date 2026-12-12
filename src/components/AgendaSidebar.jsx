// src/components/AgendaSidebar.jsx
import React, { useMemo, useState, useEffect } from 'react';
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  addDays, addMonths, subMonths, isSameMonth, isSameDay
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Plus, Check } from 'lucide-react';

export default function AgendaSidebar({
  currentDate,
  onSelectDate,
  onNewEvent,
  categories,
  visibleCategories,
  onToggleCategory,
  showFinance,
  onToggleFinance,
  showInbox,
  onToggleInbox
}) {
  const [miniMonth, setMiniMonth] = useState(currentDate);

  useEffect(() => {
    setMiniMonth(currentDate);
  }, [currentDate]);

  const miniDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(miniMonth));
    const end = endOfWeek(endOfMonth(miniMonth));
    const list = [];
    let d = start;
    while (d <= end) {
      list.push(d);
      d = addDays(d, 1);
    }
    return list;
  }, [miniMonth]);

  return (
    <aside className="hidden lg:flex flex-col gap-5 w-64 shrink-0 bg-gradient-to-b from-white/10 to-white/5 border border-white/10 rounded-3xl p-4 backdrop-blur-xl h-fit">
      {/* Botão Criar estilo Google Calendar */}
      <button
        type="button"
        onClick={() => onNewEvent(currentDate)}
        className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 transition-all active:scale-95"
      >
        <Plus size={18} />
        <span>Criar Evento</span>
      </button>

      {/* Mini Calendário */}
      <div className="bg-black/30 border border-white/5 rounded-2xl p-3">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-bold text-slate-200 capitalize">
            {format(miniMonth, 'MMMM yyyy', { locale: ptBR })}
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setMiniMonth(subMonths(miniMonth, 1))}
              aria-label="Mês anterior"
              className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => setMiniMonth(addMonths(miniMonth, 1))}
              aria-label="Próximo mês"
              className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
          {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
            <span key={i} className="text-[10px] font-bold text-slate-500">
              {d}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5">
          {miniDays.map((day) => {
            const isSelected = isSameDay(day, currentDate);
            const isToday = isSameDay(day, new Date());
            const inMonth = isSameMonth(day, miniMonth);

            return (
              <button
                key={format(day, 'yyyy-MM-dd')}
                type="button"
                onClick={() => onSelectDate(day)}
                className={`h-7 w-7 mx-auto rounded-full text-[11px] font-bold flex items-center justify-center transition-all ${
                  isSelected
                    ? 'bg-cyan-500 text-white shadow-[0_0_8px_rgba(6,182,212,0.6)]'
                    : isToday
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : inMonth
                        ? 'text-slate-300 hover:bg-white/10'
                        : 'text-slate-600 hover:bg-white/5'
                }`}
              >
                {format(day, 'd')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Camadas Integradas */}
      <div className="space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 px-1">
          Camadas
        </div>
        <button
          type="button"
          onClick={onToggleFinance}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-white/5 text-xs font-medium text-slate-200 transition-colors"
        >
          <span className={`w-4 h-4 rounded flex items-center justify-center border ${showFinance ? 'bg-emerald-500 border-emerald-400 text-slate-950' : 'border-white/20'}`}>
            {showFinance && <Check size={11} strokeWidth={3} />}
          </span>
          <span>Caixa / Financeiro</span>
        </button>

        <button
          type="button"
          onClick={onToggleInbox}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-white/5 text-xs font-medium text-slate-200 transition-colors"
        >
          <span className={`w-4 h-4 rounded flex items-center justify-center border ${showInbox ? 'bg-amber-500 border-amber-400 text-slate-950' : 'border-white/20'}`}>
            {showInbox && <Check size={11} strokeWidth={3} />}
          </span>
          <span>Tarefas do Inbox</span>
        </button>
      </div>

      {/* Filtro por Categorias */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 px-1">
          Minhas Agendas
        </div>
        {Object.entries(categories).map(([key, cfg]) => {
          const ativo = visibleCategories[key] !== false;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onToggleCategory(key)}
              className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-white/5 text-xs font-medium text-slate-300 transition-colors"
            >
              <span className={`w-4 h-4 rounded flex items-center justify-center border ${ativo ? `${cfg.dot} border-transparent text-slate-950` : 'border-white/20'}`}>
                {ativo && <Check size={11} strokeWidth={3} />}
              </span>
              <span className="truncate">{cfg.label}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}