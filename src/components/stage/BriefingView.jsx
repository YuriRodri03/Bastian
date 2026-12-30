// src/components/stage/BriefingView.jsx
import React, { useState } from 'react';
import {
  CloudSun,
  CloudRain,
  Coins,
  Landmark,
  Calendar,
  CheckSquare,
  Wallet,
  Dumbbell,
  Moon,
  AlertTriangle,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  RefreshCw
} from 'lucide-react';
import { useUiStore } from '../../store/useUiStore';
import { useStageStore } from '../../store/useStageStore';
import { montarBriefingDoDia } from '../../services/bastian/briefingEngine';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const toBRL = (v) => BRL.format(Number(v) || 0);

const INSIGHT_STYLE = {
  critico: {
    box: 'bg-rose-500/15 border-rose-500/35 text-rose-200',
    icon: AlertCircle,
    iconCls: 'text-rose-400'
  },
  atencao: {
    box: 'bg-amber-500/12 border-amber-500/30 text-amber-100',
    icon: AlertTriangle,
    iconCls: 'text-amber-400'
  },
  positivo: {
    box: 'bg-emerald-500/12 border-emerald-500/30 text-emerald-100',
    icon: CheckCircle2,
    iconCls: 'text-emerald-400'
  },
  info: {
    box: 'bg-cyan-500/12 border-cyan-500/30 text-cyan-100',
    icon: Sparkles,
    iconCls: 'text-cyan-400'
  }
};

export default function BriefingView({ data, onNavigate }) {
  const hideValues = useUiStore((s) => s.privacyMode);
  const openStage = useStageStore((s) => s.openStage);
  const [refreshing, setRefreshing] = useState(false);

  const clima = data?.clima || null;
  const dolar = data?.mercado?.dolar || null;
  const selic = data?.mercado?.selic || null;
  const agenda = Array.isArray(data?.agenda_hoje) ? data.agenda_hoje : [];
  const tarefas = Array.isArray(data?.tarefas_prioritarias) ? data.tarefas_prioritarias : [];
  const financas = data?.financas || {};
  const saude = data?.saude || {};
  const insights = Array.isArray(data?.insights_cruzados) ? data.insights_cruzados : [];

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const novo = await montarBriefingDoDia({ incluirWeb: true });
      openStage('briefing', novo, 'Briefing Executivo');
    } finally {
      setRefreshing(false);
    }
  };

  const money = (v) => (
    <span className={hideValues ? 'blur-sm select-none' : ''}>{toBRL(v)}</span>
  );

  return (
    <div className="space-y-4">
      {/* Hero: Saudação + Clima & Mercado */}
      <div className="bg-gradient-to-br from-cyan-500/15 via-indigo-500/10 to-transparent border border-cyan-500/25 rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              {data?.saudacao || 'Briefing'}, senhor
            </p>
            <p className="text-xs text-slate-300 capitalize mt-0.5">
              {data?.data_formatada || 'Hoje'}
              {data?.gerado_em ? ` · ${data.gerado_em}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Atualizar briefing"
            aria-label="Atualizar briefing"
            className="p-1.5 rounded-lg bg-black/30 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-cyan-300 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {clima && (
            <div className="flex items-center gap-1.5 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5 text-[11px]">
              {Number(clima.probChuva || 0) >= 40 ? (
                <CloudRain size={13} className="text-cyan-400" />
              ) : (
                <CloudSun size={13} className="text-amber-300" />
              )}
              <span className="font-mono font-bold text-white">{Math.round(Number(clima.tempAtual))}°C</span>
              <span className="text-slate-400">· {clima.probChuva}% chuva</span>
            </div>
          )}

          {dolar && (
            <div className="flex items-center gap-1.5 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5 text-[11px]">
              <Coins size={13} className="text-emerald-400" />
              <span className="text-slate-400">USD</span>
              <span className="font-mono font-bold text-white">R$ {Number(dolar.valor).toFixed(2)}</span>
            </div>
          )}

          {selic && (
            <div className="flex items-center gap-1.5 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5 text-[11px]">
              <Landmark size={13} className="text-indigo-400" />
              <span className="text-slate-400">Selic</span>
              <span className="font-mono font-bold text-indigo-200">{selic.valor}%</span>
            </div>
          )}
        </div>
      </div>

      {/* Insights Cruzados */}
      {insights.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Sparkles size={11} className="text-cyan-400" /> Radar Proativo ({insights.length})
          </h4>
          <div className="space-y-2">
            {insights.slice(0, 4).map((ins) => {
              const st = INSIGHT_STYLE[ins.severidade] || INSIGHT_STYLE.info;
              const Icon = st.icon;
              return (
                <div key={ins.id} className={`p-3 rounded-2xl border ${st.box} flex items-start gap-2.5`}>
                  <Icon size={15} className={`${st.iconCls} shrink-0 mt-0.5`} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-snug">{ins.titulo}</div>
                    <p className="text-[11px] opacity-85 leading-relaxed mt-0.5">{ins.detalhe}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Agenda & Tarefas de Hoje */}
      <div className="bg-black/30 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Calendar size={12} className="text-indigo-400" /> Hoje ({agenda.length} compromissos · {tarefas.length} tarefas)
          </span>
          <button
            type="button"
            onClick={() => onNavigate('/agenda')}
            className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-0.5"
          >
            Agenda <ArrowRight size={11} />
          </button>
        </div>

        {agenda.length === 0 && tarefas.length === 0 ? (
          <p className="text-xs text-slate-400">Dia livre de compromissos e pendências no Inbox.</p>
        ) : (
          <div className="space-y-1.5">
            {agenda.slice(0, 4).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-2 text-xs bg-white/5 px-2.5 py-1.5 rounded-xl">
                <span className="text-slate-100 truncate font-medium">{ev.titulo}</span>
                <span className="font-mono text-[10px] text-cyan-300 shrink-0">{ev.hora}</span>
              </div>
            ))}
            {tarefas.slice(0, 3).map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 text-xs px-2.5 py-1 rounded-xl bg-white/[0.02]">
                <span className="flex items-center gap-1.5 text-slate-300 truncate">
                  <CheckSquare size={11} className={t.atrasada ? 'text-amber-400 shrink-0' : 'text-slate-500 shrink-0'} />
                  <span className="truncate">{t.titulo}</span>
                </span>
                {t.atrasada && (
                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 shrink-0">
                    Atrasada
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Finanças & Saúde */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('/financeiro')}
          className="text-left bg-black/30 hover:bg-white/5 border border-white/10 rounded-2xl p-3 transition-colors space-y-1"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-emerald-400">
            <Wallet size={12} /> Saldo
          </div>
          <div className="font-mono text-sm font-bold text-white">{money(financas.saldo_atual)}</div>
          <div className="text-[10px] text-slate-400">
            Proj.: <span className="font-mono text-slate-300">{money(financas.saldo_projetado)}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('/treino')}
          className="text-left bg-black/30 hover:bg-white/5 border border-white/10 rounded-2xl p-3 transition-colors space-y-1"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-cyan-400">
            <Dumbbell size={12} /> Saúde & Treino
          </div>
          <div className="text-xs font-bold text-white flex items-center gap-1">
            <Moon size={11} className="text-indigo-300" />
            {saude.ultimo_sono_horas != null ? `${saude.ultimo_sono_horas}h sono` : 'Sem sono reg.'}
          </div>
          <div className="text-[10px] text-slate-400 truncate">
            {saude.proxima_ficha ? `Próx.: ${saude.proxima_ficha.titulo}` : `${saude.treinos_ultimos_7d || 0} treinos (7d)`}
          </div>
        </button>
      </div>
    </div>
  );
}
