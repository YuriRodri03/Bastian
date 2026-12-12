// src/components/AgendaSidebar.jsx
import React, { useMemo, useState, useEffect } from 'react';
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  addDays, addMonths, subMonths, isSameMonth, isSameDay
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, ChevronDown, Plus, Check } from 'lucide-react';
import { useAgendaStore } from '../store/useAgendaStore';

export default function AgendaSidebar({
  currentDate,
  onSelectDate,
  onNewEvent,
  categories,
  visibleCategories = {},
  onToggleCategory,
  showFinance,
  onToggleFinance,
  showInbox,
  onToggleInbox
}) {
  const agendaItems = useAgendaStore((state) => state.agendaItems);

  const [miniMonth, setMiniMonth] = useState(currentDate);
  const [openLayers, setOpenLayers] = useState(true);
  const [openCalendars, setOpenCalendars] = useState(true);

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

  // Conjunto de datas com compromissos visíveis (para o pontinho no mini-calendário)
  // e contagem por categoria no mês exibido
  const { diasComEventos, contagemPorCategoria } = useMemo(() => {
    const datas = new Set();
    const contagem = {};
    const mesPrefixo = format(miniMonth, 'yyyy-MM');

    (agendaItems || []).forEach((item) => {
      if (!item?.date) return;
      const cat = item.category || 'evento';

      if (String(item.date).startsWith(mesPrefixo)) {
        contagem[cat] = (contagem[cat] || 0) + 1;
      }
      if (visibleCategories[cat] !== false) {
        datas.add(item.date);
      }
    });

    return { diasComEventos: datas, contagemPorCategoria: contagem };
  }, [agendaItems, miniMonth, visibleCategories]);

  const categoryEntries = Object.entries(categories || {});
  const todasAtivas = categoryEntries.every(([key]) => visibleCategories[key] !== false);

  const handleToggleAllCategories = () => {
    categoryEntries.forEach(([key]) => {
      const ativo = visibleCategories[key] !== false;
      if (todasAtivas ? ativo : !ativo) {
        onToggleCategory(key);
      }
    });
  };

  return (
    <aside className="hidden lg:flex flex-col gap-5 w-64 shrink-0 bg-gradient-to-b from-white/10 to-white/5 border border-white/10 rounded-3xl p-4 backdrop-blur-xl h-fit sticky top-6">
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
          <button
            type="button"
            onClick={() => setMiniMonth(new Date())}
            title="Voltar para o mês atual"
            className="text-xs font-bold text-slate-200 hover:text-cyan-300 capitalize transition-colors text-left"
          >
            {format(miniMonth, 'MMMM yyyy', { locale: ptBR })}
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setMiniMonth(subMonths(miniMonth, 1))}
              aria-label="Mês anterior"
              className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => setMiniMonth(addMonths(miniMonth, 1))}
              aria-label="Próximo mês"
              className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors"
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
            const iso = format(day, 'yyyy-MM-dd');
            const isSelected = isSameDay(day, currentDate);
            const isToday = isSameDay(day, new Date());
            const inMonth = isSameMonth(day, miniMonth);
            const temEvento = diasComEventos.has(iso);

            return (
              <button
                key={iso}
                type="button"
                onClick={() => onSelectDate(day)}
                aria-label={format(day, "d 'de' MMMM", { locale: ptBR })}
                aria-pressed={isSelected}
                className={`relative h-7 w-7 mx-auto rounded-full text-[11px] font-bold flex items-center justify-center transition-all ${
                  isSelected
                    ? 'bg-cyan-500 text-white shadow-[0_0_8px_rgba(6,182,212,0.6)]'
                    : isToday
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : inMonth
                        ? 'text-slate-300 hover:bg-white/10'
                        : 'text-slate-600 hover:bg-white/5'
                }`}
              >
                <span>{format(day, 'd')}</span>
                {temEvento && (
                  <span
                    className={`absolute bottom-0.5 w-1 h-1 rounded-full ${
                      isSelected ? 'bg-white' : inMonth ? 'bg-cyan-400' : 'bg-slate-600'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Camadas Integradas */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => setOpenLayers((v) => !v)}
          aria-expanded={openLayers}
          className="w-full flex items-center justify-between px-1 py-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200 transition-colors"
        >
          <span>Camadas</span>
          <ChevronDown
            size={13}
            className={`transition-transform duration-200 ${openLayers ? '' : '-rotate-90'}`}
          />
        </button>

        {openLayers && (
          <div className="space-y-1">
            <button
              type="button"
              role="checkbox"
              aria-checked={Boolean(showFinance)}
              onClick={onToggleFinance}
              className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-white/5 text-xs font-medium text-slate-200 transition-colors"
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                  showFinance ? 'bg-emerald-500 border-emerald-400 text-slate-950' : 'border-white/20'
                }`}
              >
                {showFinance && <Check size={11} strokeWidth={3} />}
              </span>
              <span className="truncate">Caixa / Financeiro</span>
            </button>

            <button
              type="button"
              role="checkbox"
              aria-checked={Boolean(showInbox)}
              onClick={onToggleInbox}
              className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-white/5 text-xs font-medium text-slate-200 transition-colors"
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                  showInbox ? 'bg-amber-500 border-amber-400 text-slate-950' : 'border-white/20'
                }`}
              >
                {showInbox && <Check size={11} strokeWidth={3} />}
              </span>
              <span className="truncate">Tarefas do Inbox</span>
            </button>
          </div>
        )}
      </div>

      {/* Filtro por Categorias */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-1 py-0.5">
          <button
            type="button"
            onClick={() => setOpenCalendars((v) => !v)}
            aria-expanded={openCalendars}
            className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200 transition-colors"
          >
            <ChevronDown
              size={13}
              className={`transition-transform duration-200 ${openCalendars ? '' : '-rotate-90'}`}
            />
            <span>Minhas Agendas</span>
          </button>

          {openCalendars && categoryEntries.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAllCategories}
              className="text-[10px] font-bold text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              {todasAtivas ? 'Limpar' : 'Todas'}
            </button>
          )}
        </div>

        {openCalendars && (
          <div className="space-y-1">
            {categoryEntries.map(([key, cfg]) => {
              const ativo = visibleCategories[key] !== false;
              const qtd = contagemPorCategoria[key] || 0;

              return (
                <button
                  key={key}
                  type="button"
                  role="checkbox"
                  aria-checked={ativo}
                  onClick={() => onToggleCategory(key)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-white/5 text-xs font-medium text-slate-300 transition-colors"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                        ativo ? `${cfg.dot} border-transparent text-slate-950` : 'border-white/20'
                      }`}
                    >
                      {ativo && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span className={`truncate ${ativo ? 'text-slate-200' : 'text-slate-500'}`}>
                      {cfg.label}
                    </span>
                  </span>

                  {qtd > 0 && (
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {qtd}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}