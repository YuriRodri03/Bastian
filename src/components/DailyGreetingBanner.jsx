// src/components/DailyGreetingBanner.jsx
// Saudação proativa inteligente na 1ª visita do dia com atalhos de Protocolos J.A.R.V.I.S.
import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import { Sparkles, X, Sun, Timer, Dumbbell, Moon, Loader2 } from 'lucide-react';
import { executeProtocol } from '../services/bastian/protocolEngine';

const DISMISS_KEY = 'bastian:greeting_dismissed_date';

const getTodayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const isDismissedToday = () => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DISMISS_KEY) === getTodayISO();
  } catch {
    return false;
  }
};

export default function DailyGreetingBanner({
  saudacao,
  eventosHoje = 0,
  contasUrgentes = 0,
  tarefasPendentes = 0
}) {
  const [dismissed, setDismissed] = useState(isDismissedToday);
  const [runningProtocol, setRunningProtocol] = useState(null);

  if (dismissed) return null;

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, getTodayISO());
    } catch {
      /* ignore */
    }
    setDismissed(true);
  };

  const handleRun = async (protocolId) => {
    if (runningProtocol) return;
    setRunningProtocol(protocolId);
    try {
      const res = await executeProtocol(protocolId);
      if (res?.status === 'sucesso') {
        toast.success(res.mensagem);
      } else {
        toast.error(res?.mensagem || 'Não foi possível executar o protocolo.');
      }
    } finally {
      setRunningProtocol(null);
    }
  };

  const resumoParts = [];
  if (contasUrgentes > 0) resumoParts.push(`${contasUrgentes} conta(s) vencendo`);
  if (eventosHoje > 0) resumoParts.push(`${eventosHoje} compromisso(s) hoje`);
  if (tarefasPendentes > 0) resumoParts.push(`${tarefasPendentes} tarefa(s) pendente(s)`);
  const linhaResumo =
    resumoParts.length > 0
      ? `Radar de hoje: ${resumoParts.join(' · ')}.`
      : 'Agenda e vencimentos sob controle hoje. Pronto para acelerar.';

  return (
    <div className="w-full max-w-7xl mb-5 rounded-2xl bg-gradient-to-r from-cyan-500/12 via-indigo-500/10 to-purple-500/10 border border-cyan-500/25 px-4 py-3 backdrop-blur-xl shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-3">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold text-white leading-snug">
            {saudacao}, Yuri — Bastian online e pronto para protocolos.
          </p>
          <p className="text-[11px] text-slate-300 mt-0.5 truncate">{linhaResumo}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap shrink-0">
        <button
          type="button"
          disabled={Boolean(runningProtocol)}
          onClick={() => handleRun('manha')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-200 text-[11px] font-bold transition-all disabled:opacity-50"
        >
          {runningProtocol === 'manha' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sun className="w-3.5 h-3.5" />}
          <span>Manhã</span>
        </button>

        <button
          type="button"
          disabled={Boolean(runningProtocol)}
          onClick={() => handleRun('foco')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 text-indigo-200 text-[11px] font-bold transition-all disabled:opacity-50"
        >
          {runningProtocol === 'foco' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Timer className="w-3.5 h-3.5" />}
          <span>Foco</span>
        </button>

        <button
          type="button"
          disabled={Boolean(runningProtocol)}
          onClick={() => handleRun('treino')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold transition-all disabled:opacity-50"
        >
          {runningProtocol === 'treino' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Dumbbell className="w-3.5 h-3.5" />}
          <span>Treino</span>
        </button>

        <button
          type="button"
          disabled={Boolean(runningProtocol)}
          onClick={() => handleRun('encerrar_dia')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/35 text-purple-200 text-[11px] font-bold transition-all disabled:opacity-50"
        >
          {runningProtocol === 'encerrar_dia' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Moon className="w-3.5 h-3.5" />}
          <span>Encerrar Dia</span>
        </button>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dispensar saudação de hoje"
          title="Ocultar por hoje"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors ml-0.5"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
