// src/components/AgendaTimeGrid.jsx
import React, { useEffect, useRef, useState } from 'react';
import { format, isSameDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CheckSquare, Plus } from 'lucide-react';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const HOUR_HEIGHT = 60; // 60px por hora = 1px por minuto

const parseTimeToMinutes = (timeStr) => {
  if (!timeStr) return null;
  const [h, m] = String(timeStr).split(':').map(Number);
  if (Number.isNaN(h)) return null;
  return h * 60 + (Number.isNaN(m) ? 0 : m);
};

export default function AgendaTimeGrid({
  days,
  eventosDoDia,
  transacoesDoDia,
  tarefasPendentesDoDia,
  getCategoryStyle,
  tituloTransacao,
  onSlotClick,
  onEventClick,
  onDayHeaderClick
}) {
  const scrollRef = useRef(null);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });

  // Atualiza a linha do horário atual a cada minuto
  useEffect(() => {
    const timer = setInterval(() => {
      const n = new Date();
      setNowMinutes(n.getHours() * 60 + n.getMinutes());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // Auto-scroll para 07:00 ao montar
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 7 * HOUR_HEIGHT - 20;
    }
  }, [days.length]);

  const isSingleDay = days.length === 1;
  const colsClass = isSingleDay ? 'grid-cols-1' : 'grid-cols-7';

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden bg-black/20">
      {/* CABEÇALHO DOS DIAS */}
      <div className="flex border-b border-white/10 bg-black/40 shrink-0">
        <div className="w-14 sm:w-16 shrink-0 border-r border-white/10 flex items-end justify-center pb-2 text-[10px] font-mono text-slate-500">
          GMT-3
        </div>
        <div className={`flex-1 grid ${colsClass}`}>
          {days.map((day) => {
            const isToday = isSameDay(day, new Date());
            return (
              <button
                key={format(day, 'yyyy-MM-dd')}
                type="button"
                onClick={() => onDayHeaderClick?.(day)}
                className="py-2.5 px-1 border-r border-white/5 last:border-r-0 flex flex-col items-center gap-1 hover:bg-white/5 transition-colors"
              >
                <span className={`text-[10px] font-bold uppercase tracking-wider ${isToday ? 'text-cyan-400' : 'text-slate-400'}`}>
                  {format(day, isSingleDay ? 'EEEE' : 'EEE', { locale: ptBR })}
                </span>
                <span
                  className={`text-sm sm:text-base font-bold w-8 h-8 rounded-full flex items-center justify-center ${
                    isToday
                      ? 'bg-cyan-500 text-white shadow-[0_0_12px_rgba(6,182,212,0.5)]'
                      : 'text-slate-200'
                  }`}
                >
                  {format(day, 'd')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* FAIXA "DIA INTEIRO" (Eventos sem horário + Financeiro + Inbox) */}
      <div className="flex border-b border-white/10 bg-black/30 shrink-0 max-h-28 overflow-y-auto custom-scrollbar">
        <div className="w-14 sm:w-16 shrink-0 border-r border-white/10 p-1.5 flex items-start justify-center text-[9px] font-bold uppercase text-slate-500 text-center leading-tight">
          Dia todo
        </div>
        <div className={`flex-1 grid ${colsClass}`}>
          {days.map((day) => {
            const dataISO = format(day, 'yyyy-MM-dd');
            const semHora = eventosDoDia(dataISO).filter((e) => !e.time);
            const transacoes = transacoesDoDia(dataISO);
            const tarefas = tarefasPendentesDoDia(dataISO);

            return (
              <div
                key={`allday-${dataISO}`}
                className="p-1 border-r border-white/5 last:border-r-0 flex flex-col gap-1 min-h-[34px]"
              >
                {semHora.map((ev) => {
                  const style = getCategoryStyle(ev.category);
                  return (
                    <button
                      key={`ad-ev-${ev.id}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEventClick(ev);
                      }}
                      className={`text-left px-1.5 py-0.5 border-l-2 rounded text-[10px] font-bold truncate ${style.badge} ${ev.is_completed ? 'opacity-50 line-through' : ''}`}
                      title={ev.title}
                    >
                      {ev.title}
                    </button>
                  );
                })}

                {transacoes.map((t) => {
                  const isDespesa = t.type === 'despesa';
                  return (
                    <button
                      key={`ad-fin-${t.id}`}
                      type="button"
                      onClick={() => onDayHeaderClick?.(day)}
                      className={`text-left px-1.5 py-0.5 border-l-2 rounded text-[10px] font-bold flex justify-between gap-1 ${
                        isDespesa
                          ? 'bg-rose-500/15 border-rose-500 text-rose-300'
                          : 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                      }`}
                      title={tituloTransacao(t)}
                    >
                      <span className="truncate">{tituloTransacao(t)}</span>
                      <span className="font-mono shrink-0 hidden md:inline">R${Number(t.amount).toFixed(0)}</span>
                    </button>
                  );
                })}

                {tarefas.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onDayHeaderClick?.(day)}
                    className="text-left px-1.5 py-0.5 border-l-2 border-amber-500 bg-amber-500/15 text-amber-300 rounded text-[10px] font-bold flex items-center gap-1 truncate"
                  >
                    <CheckSquare size={10} className="shrink-0" />
                    <span className="truncate">{tarefas.length} tarefa(s)</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* GRADE HORÁRIA ROLÁVEL (00h - 23h) */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto custom-scrollbar relative">
        <div className="flex" style={{ height: `${24 * HOUR_HEIGHT}px` }}>
          {/* Coluna de rótulos de hora */}
          <div className="w-14 sm:w-16 shrink-0 border-r border-white/10 relative select-none bg-black/20">
            {HOURS.map((h) => (
              <div
                key={h}
                style={{ top: `${h * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
                className="absolute inset-x-0 flex justify-end pr-2 -mt-2 text-[10px] font-mono text-slate-500"
              >
                {h > 0 ? `${String(h).padStart(2, '0')}:00` : ''}
              </div>
            ))}
          </div>

          {/* Colunas dos dias */}
          <div className={`flex-1 grid ${colsClass} relative`}>
            {days.map((day) => {
              const dataISO = format(day, 'yyyy-MM-dd');
              const isToday = isSameDay(day, new Date());
              const comHora = eventosDoDia(dataISO).filter((e) => Boolean(e.time));

              return (
                <div
                  key={`col-${dataISO}`}
                  className="relative border-r border-white/5 last:border-r-0"
                >
                  {/* Slots clicáveis de 1 em 1 hora */}
                  {HOURS.map((h) => {
                    const horaStr = `${String(h).padStart(2, '0')}:00`;
                    return (
                      <button
                        key={h}
                        type="button"
                        onClick={() => onSlotClick(day, horaStr)}
                        aria-label={`Agendar em ${dataISO} às ${horaStr}`}
                        style={{ height: `${HOUR_HEIGHT}px` }}
                        className="w-full block border-b border-white/[0.06] hover:bg-cyan-500/10 transition-colors group relative text-left"
                      >
                        <span className="opacity-0 group-hover:opacity-100 absolute right-1.5 top-1 text-[9px] font-mono text-cyan-300 flex items-center gap-0.5 pointer-events-none">
                          <Plus size={10} /> {horaStr}
                        </span>
                      </button>
                    );
                  })}

                  {/* Linha do horário atual */}
                  {isToday && (
                    <div
                      style={{ top: `${nowMinutes}px` }}
                      className="absolute inset-x-0 z-20 pointer-events-none flex items-center"
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-rose-500 -ml-1.5 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
                      <div className="flex-1 h-[2px] bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]" />
                    </div>
                  )}

                  {/* Blocos de eventos posicionados pelo horário */}
                  {comHora.map((ev) => {
                    const mins = parseTimeToMinutes(ev.time);
                    if (mins === null) return null;
                    const style = getCategoryStyle(ev.category);

                    return (
                      <button
                        key={`grid-ev-${ev.id}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEventClick(ev);
                        }}
                        style={{
                          top: `${mins}px`,
                          minHeight: '44px'
                        }}
                        className={`absolute left-1 right-1 z-10 px-2 py-1 rounded-lg border-l-2 text-left shadow-md backdrop-blur-md transition-transform hover:scale-[1.01] ${style.badge} ${ev.is_completed ? 'opacity-55 line-through' : ''}`}
                        title={`${ev.time.substring(0, 5)} · ${ev.title}`}
                      >
                        <div className="text-[10px] font-mono opacity-80 leading-none">
                          {ev.time.substring(0, 5)}
                        </div>
                        <div className="text-[11px] font-bold truncate mt-0.5 leading-tight">
                          {ev.title}
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}