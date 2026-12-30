// src/components/agenda/GoogleCalendarBar.jsx
import React, { useState } from 'react';
import {
  CalendarSync,
  Download,
  RefreshCw,
  CheckCircle2,
  Unplug,
  Info,
  X
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useGoogleCalendarStore } from '../../store/useGoogleCalendarStore';
import { agendaItemsToICS } from '../../services/googleCalendarService';
import { downloadFile } from '../../utils/exportData';
import { getLocalTodayISO } from '../../store/storeHelpers';

export default function GoogleCalendarBar({ agendaItems, addAgendaItem }) {
  const {
    configured,
    connected,
    syncing,
    lastSyncAt,
    lastSyncSummary,
    error,
    syncNow,
    disconnect
  } = useGoogleCalendarStore();

  const [showSetupHelp, setShowSetupHelp] = useState(false);

  const handleExportICS = () => {
    const ics = agendaItemsToICS(agendaItems);
    downloadFile(ics, `bastian-agenda-${getLocalTodayISO()}.ics`, 'text/calendar;charset=utf-8');
    toast.success(`Arquivo .ics exportado (${agendaItems.length} compromissos)!`);
  };

  const handleConnectOrSync = async () => {
    if (!configured) {
      setShowSetupHelp((v) => !v);
      return;
    }

    try {
      const summary = await syncNow({ agendaItems, addAgendaItem });
      if (summary) {
        toast.success(
          `Google Calendar sincronizado! ${summary.imported} importado(s) · ${summary.exported} enviado(s).`
        );
      }
    } catch (err) {
      toast.error(err?.message || 'Não foi possível sincronizar com o Google Calendar.');
    }
  };

  return (
    <div className="w-full max-w-7xl mb-4 space-y-2">
      <div className="bg-slate-900/70 border border-white/10 rounded-2xl px-4 py-2.5 backdrop-blur-md flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`p-1.5 rounded-xl border shrink-0 ${
              connected
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : 'bg-cyan-500/10 border-cyan-500/25 text-cyan-300'
            }`}
          >
            {connected ? <CheckCircle2 size={15} /> : <CalendarSync size={15} />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
              <span>Google Calendar</span>
              {connected ? (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Conectado{lastSyncAt ? ` · ${lastSyncAt}` : ''}
                </span>
              ) : (
                <span className="text-[10px] font-medium text-slate-400">
                  {configured ? 'Pronto para conectar' : 'Exportação .ics e link 1-clique ativos'}
                </span>
              )}
            </div>
            {lastSyncSummary && connected && (
              <p className="text-[11px] text-slate-400">
                Último sync: {lastSyncSummary.imported} importado(s), {lastSyncSummary.exported} enviado(s) · novos compromissos espelham automaticamente.
              </p>
            )}
            {error && <p className="text-[11px] text-rose-300">{error}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportICS}
            title="Baixar arquivo .ics compatível com Google Calendar, Apple Calendar e Outlook"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 transition-colors"
          >
            <Download size={13} className="text-cyan-300" />
            <span>Exportar .ics</span>
          </button>

          <button
            type="button"
            onClick={handleConnectOrSync}
            disabled={syncing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 hover:from-cyan-500/30 hover:to-indigo-500/30 border border-cyan-500/35 text-xs font-bold text-cyan-200 transition-all disabled:opacity-50"
          >
            <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
            <span>
              {syncing
                ? 'Sincronizando...'
                : connected
                  ? 'Sincronizar agora'
                  : configured
                    ? 'Conectar & Sincronizar'
                    : 'Ativar Sync Automático'}
            </span>
          </button>

          {connected && (
            <button
              type="button"
              onClick={() => {
                disconnect();
                toast('Google Calendar desconectado.');
              }}
              title="Desconectar Google Calendar"
              aria-label="Desconectar Google Calendar"
              className="p-1.5 rounded-xl bg-white/5 hover:bg-rose-500/15 border border-white/10 text-slate-400 hover:text-rose-300 transition-colors"
            >
              <Unplug size={13} />
            </button>
          )}
        </div>
      </div>

      {showSetupHelp && !configured && (
        <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-4 text-xs text-slate-300 space-y-2 animate-in fade-in duration-150">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-cyan-300 flex items-center gap-1.5">
              <Info size={14} /> Como ativar a sincronização bidirecional (3 passos rápidos)
            </span>
            <button
              type="button"
              onClick={() => setShowSetupHelp(false)}
              aria-label="Fechar instruções"
              className="text-slate-400 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
          <ol className="list-decimal list-inside space-y-1 text-slate-300 leading-relaxed">
            <li>
              No <span className="text-white font-semibold">Google Cloud Console</span>, ative a{' '}
              <span className="font-mono text-cyan-300">Google Calendar API</span> e crie um{' '}
              <span className="text-white font-semibold">ID do cliente OAuth 2.0 (Aplicativo da Web)</span>.
            </li>
            <li>
              Em <span className="text-white font-semibold">Origens JavaScript autorizadas</span>, adicione{' '}
              <span className="font-mono text-cyan-300">https://usebastian.vercel.app</span> e{' '}
              <span className="font-mono text-cyan-300">http://localhost:5173</span>.
            </li>
            <li>
              Adicione a variável <span className="font-mono text-emerald-300">VITE_GOOGLE_CLIENT_ID</span> nas Environment Variables da Vercel e faça Redeploy.
            </li>
          </ol>
          <p className="text-[11px] text-slate-400">
            Enquanto isso, o botão <span className="text-slate-200 font-semibold">Exportar .ics</span> e o atalho de 1 clique dentro de cada evento já funcionam normalmente.
          </p>
        </div>
      )}
    </div>
  );
}
