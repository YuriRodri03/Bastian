// src/components/stage/DayWrapView.jsx
import React from 'react';
import {
  Moon, CheckCircle2, Flame, Timer, Calendar, Dumbbell, ArrowRight, Sparkles
} from 'lucide-react';

export default function DayWrapView({ data, onNavigate }) {
  if (!data) return null;

  const {
    tasks = { completed: 0, pendingCount: 0, pendingSample: [] },
    habits = { doneCount: 0, totalCount: 0, pendingNames: [] },
    focusMinutesToday = 0,
    trainedToday = false,
    loggedMoodOrSleepToday = false,
    tomorrowEvents = []
  } = data;

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-purple-500/15 via-indigo-500/10 to-transparent border border-purple-500/25 rounded-2xl p-4">
        <div className="flex items-center gap-2 text-xs font-bold text-purple-300 uppercase tracking-wider mb-1">
          <Moon className="w-4 h-4" />
          <span>Fechamento Executivo do Dia</span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Excelente fechamento, Yuri. Aqui está o balanço do que você entregou hoje e o que vem pela frente amanhã.
        </p>
      </div>

      {/* 3 métricas rápidas do dia */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-black/30 border border-white/10 rounded-xl p-3 text-center">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
          <div className="text-lg font-mono font-bold text-white">{tasks.completed}</div>
          <div className="text-[10px] text-slate-400">Tarefas feitas</div>
        </div>

        <div className="bg-black/30 border border-white/10 rounded-xl p-3 text-center">
          <Flame className="w-4 h-4 text-amber-400 mx-auto mb-1" />
          <div className="text-lg font-mono font-bold text-white">
            {habits.doneCount}/{habits.totalCount}
          </div>
          <div className="text-[10px] text-slate-400">Hábitos hoje</div>
        </div>

        <div className="bg-black/30 border border-white/10 rounded-xl p-3 text-center">
          <Timer className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
          <div className="text-lg font-mono font-bold text-white">{focusMinutesToday}m</div>
          <div className="text-[10px] text-slate-400">Deep Work</div>
        </div>
      </div>

      {/* Status físico & check-in mental */}
      <div className="flex flex-wrap gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
            trainedToday
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : 'bg-white/5 border-white/10 text-slate-400'
          }`}
        >
          <Dumbbell className="w-3.5 h-3.5" />
          {trainedToday ? 'Treino pago hoje' : 'Sem treino registrado hoje'}
        </span>

        {!loggedMoodOrSleepToday && (
          <button
            type="button"
            onClick={() => onNavigate?.('/treino')}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/35 text-purple-200 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" /> Fazer check-in de humor/sono
          </button>
        )}
      </div>

      {/* Hábitos pendentes antes de dormir */}
      {habits.pendingNames.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-3.5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Ainda dá tempo hoje ({habits.pendingNames.length})
          </p>
          <p className="text-xs text-amber-100/90">
            {habits.pendingNames.join(' · ')}
          </p>
        </div>
      )}

      {/* Prévia da agenda de amanhã */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-cyan-400" /> Agenda de Amanhã
          </h4>
          <button
            type="button"
            onClick={() => onNavigate?.('/agenda')}
            className="text-[11px] text-cyan-300 hover:text-cyan-200 font-semibold inline-flex items-center gap-1"
          >
            Ver agenda <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {tomorrowEvents.length === 0 ? (
          <div className="text-xs text-slate-500 bg-black/25 border border-white/5 rounded-xl p-3 text-center">
            Nenhum compromisso fixo agendado para amanhã.
          </div>
        ) : (
          <div className="space-y-1.5">
            {tomorrowEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between bg-indigo-500/10 border border-indigo-500/20 px-3 py-2 rounded-xl text-xs"
              >
                <span className="text-slate-200 font-semibold truncate pr-2">{ev.title}</span>
                {ev.time && (
                  <span className="font-mono font-bold text-indigo-300 bg-black/40 px-2 py-0.5 rounded shrink-0">
                    {String(ev.time).slice(0, 5)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
