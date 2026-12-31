// src/components/stage/WeeklyReviewView.jsx
import React from 'react';
import {
  CalendarRange,
  Wallet,
  Dumbbell,
  Moon,
  CheckSquare,
  TrendingUp,
  TrendingDown,
  Download,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useUiStore } from '../../store/useUiStore';
import { downloadFile } from '../../utils/exportData';
import { formatWeeklyReviewMarkdown } from '../../services/bastian/briefingEngine';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function WeeklyReviewView({ data, onNavigate }) {
  const hideValues = useUiStore((s) => s.privacyMode);
  const toMoney = (v) => (hideValues ? 'R$ •••••' : BRL.format(Number(v) || 0));

  const periodo = data?.periodo || { inicio: '', fim: '' };
  const fin = data?.financas || {};
  const saude = data?.saude || {};
  const prod = data?.produtividade || {};
  const destaques = Array.isArray(data?.destaques) ? data.destaques : [];
  const topCats = Array.isArray(fin.top_categorias) ? fin.top_categorias : [];

  const deltaGastos = fin.variacao_despesas_pct;

  const handleExportMd = () => {
    const md = formatWeeklyReviewMarkdown(data);
    downloadFile(md, `bastian-revisao-semanal-${periodo.fim || 'hoje'}.md`, 'text/markdown;charset=utf-8');
    toast.success('Revisão semanal exportada em Markdown!');
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho do período */}
      <div className="bg-gradient-to-br from-indigo-500/15 via-cyan-500/10 to-transparent border border-indigo-500/25 rounded-2xl p-4 flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <CalendarRange size={13} />
            <span>Revisão Executiva · 7 Dias</span>
          </div>
          <p className="text-xs text-slate-300 font-mono mt-1">
            {periodo.inicio} → {periodo.fim}
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportMd}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/35 text-cyan-200 text-xs font-bold transition-colors shrink-0"
        >
          <Download size={13} />
          Exportar .md
        </button>
      </div>

      {/* 4 KPIs semanais */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-black/30 border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase text-rose-300">
            <span className="flex items-center gap-1"><Wallet size={12} /> Gastos (7d)</span>
            {deltaGastos !== null && deltaGastos !== undefined && (
              <span className={`inline-flex items-center gap-0.5 font-mono ${deltaGastos > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                {deltaGastos > 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                {deltaGastos > 0 ? `+${deltaGastos}%` : `${deltaGastos}%`}
              </span>
            )}
          </div>
          <div className="font-mono text-base font-bold text-white">{toMoney(fin.despesas_semana)}</div>
          <p className="text-[10px] text-slate-400">Semana ant.: {toMoney(fin.despesas_semana_anterior)}</p>
        </div>

        <div className="bg-black/30 border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-300">
            <Wallet size={12} /> Receitas (7d)
          </div>
          <div className="font-mono text-base font-bold text-emerald-300">{toMoney(fin.receitas_semana)}</div>
          <p className="text-[10px] text-slate-400">
            Saldo líq.: <span className="font-mono text-slate-200">{toMoney(fin.saldo_semana)}</span>
          </p>
        </div>

        <div className="bg-black/30 border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-cyan-300">
            <Dumbbell size={12} /> Treinos (7d)
          </div>
          <div className="font-mono text-base font-bold text-white">
            {saude.treinos_semana ?? 0} <span className="text-xs text-slate-400">/ {saude.meta_semanal_treinos ?? 4}</span>
          </div>
          <p className="text-[10px] text-slate-400">
            Sono médio: <span className="font-mono text-cyan-300">{saude.media_sono_semana ? `${saude.media_sono_semana}h` : '--'}</span>
          </p>
        </div>

        <div className="bg-black/30 border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-purple-300">
            <CheckSquare size={12} /> Execução &amp; Foco
          </div>
          <div className="font-mono text-base font-bold text-white">
            {prod.tarefas_concluidas ?? 0} <span className="text-xs text-slate-400">feitas</span>
            {prod.deep_work_horas > 0 && (
              <span className="text-xs text-cyan-300 ml-1.5">· {prod.deep_work_horas}h foco</span>
            )}
          </div>
          <p className="text-[10px] text-slate-400">
            {prod.tarefas_pendentes ?? 0} pendentes · {prod.compromissos_semana ?? 0} eventos
          </p>
        </div>
      </div>

      {/* Top categorias de gasto */}
      {topCats.length > 0 && (
        <div className="bg-black/25 border border-white/10 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Maiores gastos da semana
            </span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/financeiro')}
                className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
              >
                Abrir Financeiro <ArrowRight size={11} />
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {topCats.map((c) => (
              <div key={c.categoria} className="flex items-center justify-between text-xs">
                <span className="text-slate-200 truncate pr-2">{c.categoria}</span>
                <span className="font-mono font-bold text-rose-300 shrink-0">{toMoney(c.total)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Destaques executivos */}
      {destaques.length > 0 && (
        <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <Sparkles size={13} /> Síntese do Bastian
          </div>
          <ul className="space-y-1.5">
            {destaques.map((d, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs text-slate-200 leading-relaxed">
                <Moon size={11} className="text-cyan-400 mt-1 shrink-0" />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
