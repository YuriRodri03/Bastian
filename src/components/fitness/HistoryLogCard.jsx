// src/components/fitness/HistoryLogCard.jsx
import React, { useState } from 'react';
import {
  Dumbbell,
  Trash2,
  ChevronDown,
  ChevronUp,
  Moon,
  BatteryCharging,
  Quote
} from 'lucide-react';
import {
  SLEEP_QUALITIES,
  ENERGY_BADGE,
  SLEEP_GOAL_HOURS,
  TAG_CONFIG,
  norm,
  formatHourBR,
  parseSleepLog,
  parseMoodLog,
  parseWorkoutLog
} from './treinoHelpers';

export const Kpi = ({ gradient, border, label, value, valueClass = 'text-white' }) => (
  <div
    className={`bg-gradient-to-br ${gradient} to-transparent border ${border} px-3.5 py-2 rounded-2xl backdrop-blur-md flex items-center gap-2.5 shadow-lg`}
  >
    <div>
      <div className="text-[9px] text-slate-400 uppercase tracking-wider font-bold">{label}</div>
      <div className={`text-sm font-bold font-mono ${valueClass}`}>{value}</div>
    </div>
  </div>
);

export const DeleteButton = ({
  confirming,
  onClick,
  title,
  confirmLabel = 'Confirmar?',
  iconSize = 16,
  className = '',
  idleClassName,
  confirmClassName
}) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-label={title}
    className={`rounded-xl transition-all flex items-center gap-1 font-bold ${className} ${
      confirming
        ? confirmClassName || 'bg-rose-500 text-white px-3 animate-pulse'
        : idleClassName || 'text-slate-400 hover:text-rose-400 bg-white/5 hover:bg-rose-500/10'
    }`}
  >
    <Trash2 size={iconSize} />
    {confirming && <span>{confirmLabel}</span>}
  </button>
);

/* Card inteligente para cada tipo de log no Histórico */
export const HistoryLogCard = ({ log, isConfirming, onDelete }) => {
  const [expanded, setExpanded] = useState(false);
  const hora = formatHourBR(log.created_at || log.date);

  // 1. LOG DE SONO
  if (log.type === 'sono') {
    const { quality, note } = parseSleepLog(log);
    const hours = Number(log.value || 0);
    const qualityObj = SLEEP_QUALITIES.find((q) => norm(q.id) === norm(quality));
    const pct = Math.min(100, Math.round((hours / SLEEP_GOAL_HOURS) * 100));
    const barColor =
      hours >= 7.5
        ? 'bg-emerald-400'
        : hours >= 6
          ? 'bg-indigo-400'
          : hours >= 5
            ? 'bg-amber-400'
            : 'bg-rose-400';

    return (
      <div className="p-4 bg-gradient-to-r from-indigo-950/35 to-black/30 border border-indigo-500/20 rounded-2xl hover:border-indigo-500/40 transition-all space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex items-center justify-center w-10 h-10 rounded-xl border bg-blue-500/15 border-blue-500/30 text-blue-300 shrink-0">
              <Moon size={18} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-white text-sm font-bold">Noite de Sono</span>
                {quality && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                      qualityObj?.color || 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                    }`}
                  >
                    {quality}
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-400 font-mono">Registrado às {hora}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="font-mono text-sm font-bold px-3 py-1 rounded-xl border bg-indigo-500/15 text-indigo-200 border-indigo-500/30">
              {hours}h
            </div>
            <DeleteButton
              confirming={isConfirming}
              onClick={onDelete}
              title="Excluir registro de sono"
              iconSize={15}
              className="p-2 text-xs"
            />
          </div>
        </div>

        {/* Mini barra de progresso da meta de 7.5h */}
        <div className="flex items-center gap-2.5 pl-13">
          <div className="flex-1 h-1.5 bg-black/50 rounded-full overflow-hidden border border-white/5">
            <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
          </div>
          <span className="text-[10px] font-mono text-slate-400 shrink-0">{pct}% da meta</span>
        </div>

        {note && (
          <div className="flex items-start gap-2 bg-black/30 border border-white/5 rounded-xl px-3 py-2 text-xs text-slate-300 leading-relaxed">
            <Quote size={12} className="text-indigo-400/70 shrink-0 mt-0.5" />
            <span>{note}</span>
          </div>
        )}
      </div>
    );
  }

  // 2. LOG DE HUMOR / MENTAL
  if (log.type === 'humor') {
    const parsed = parseMoodLog(log);
    const energyStyle = ENERGY_BADGE[parsed.energy] || 'bg-white/5 text-slate-300 border-white/10';

    return (
      <div className="p-4 bg-gradient-to-r from-purple-950/30 to-black/30 border border-purple-500/20 rounded-2xl hover:border-purple-500/40 transition-all space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`flex items-center justify-center w-10 h-10 rounded-xl border text-xl shrink-0 ${parsed.moodStyle}`}
            >
              {parsed.emoji}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-white text-sm font-bold truncate">{parsed.label}</span>
                {parsed.energy && (
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${energyStyle}`}
                  >
                    <BatteryCharging size={11} /> {parsed.energy}
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-400 font-mono">Check-in às {hora}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {parsed.score != null && (
              <div className={`font-mono text-xs font-bold px-2.5 py-1 rounded-xl border ${parsed.moodStyle}`}>
                {parsed.score}/5
              </div>
            )}
            <DeleteButton
              confirming={isConfirming}
              onClick={onDelete}
              title="Excluir check-in mental"
              iconSize={15}
              className="p-2 text-xs"
            />
          </div>
        </div>

        {parsed.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {parsed.tags.map((tag) => (
              <span
                key={tag}
                className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-cyan-500/10 text-cyan-300 border border-cyan-500/20"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {parsed.note && (
          <div className="flex items-start gap-2 bg-black/30 border border-white/5 rounded-xl px-3 py-2 text-xs text-slate-300 leading-relaxed">
            <Quote size={12} className="text-purple-400/70 shrink-0 mt-0.5" />
            <span>{parsed.note}</span>
          </div>
        )}
      </div>
    );
  }

  // 3. LOG DE TREINO (Com lista de exercícios expansível)
  if (log.type === 'treino') {
    const { title, exercises } = parseWorkoutLog(log);

    return (
      <div className="p-4 bg-black/30 border border-white/10 rounded-2xl hover:border-indigo-500/30 transition-all space-y-2.5">
        <div className="flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex items-center justify-center w-10 h-10 rounded-xl border bg-indigo-500/10 border-indigo-500/25 text-indigo-400 shrink-0">
              <Dumbbell size={18} />
            </span>
            <div className="min-w-0">
              <h4 className="text-white text-sm font-bold truncate">{title}</h4>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <span className="text-[10px] text-slate-400 font-mono">{hora}</span>
                {exercises.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="text-[10px] font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-0.5"
                  >
                    {expanded ? 'Ocultar' : `Ver ${exercises.length} exercícios`}
                    {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {log.value != null && (
              <div className="font-mono text-xs sm:text-sm font-bold px-3 py-1 rounded-xl border bg-indigo-500/10 text-indigo-300 border-indigo-500/25">
                {log.value} {log.unit || 'min'}
              </div>
            )}
            <DeleteButton
              confirming={isConfirming}
              onClick={onDelete}
              title="Excluir treino"
              iconSize={15}
              className="p-2 text-xs"
            />
          </div>
        </div>

        {expanded && exercises.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-white/5">
            {exercises.map((ex, idx) => (
              <div
                key={idx}
                className="text-[11px] text-slate-300 bg-white/5 border border-white/5 px-2.5 py-1.5 rounded-lg"
              >
                {ex}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 4. LOG DE PESO E MEDIDAS
  const style = TAG_CONFIG[log.type] || TAG_CONFIG.medida;
  const Icon = style.icon;

  return (
    <div className="flex items-center justify-between p-3.5 bg-black/30 border border-white/10 rounded-2xl hover:border-white/20 transition-all gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <span
          className={`flex items-center justify-center w-10 h-10 rounded-xl border shrink-0 ${style.bg} ${style.border} ${style.text}`}
        >
          <Icon size={18} />
        </span>
        <div className="min-w-0">
          <h4 className="text-white text-sm font-bold truncate">{log.title}</h4>
          <span className="text-[10px] text-slate-400 font-mono">
            {hora} · {log.type}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {log.value != null && (
          <div className={`font-mono text-xs sm:text-sm font-bold px-3 py-1 rounded-xl border ${style.bg} ${style.text} ${style.border}`}>
            {log.value} {log.unit}
          </div>
        )}
        <DeleteButton
          confirming={isConfirming}
          onClick={onDelete}
          title="Excluir registro"
          iconSize={15}
          className="p-2 text-xs"
        />
      </div>
    </div>
  );
};
