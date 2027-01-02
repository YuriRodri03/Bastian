// src/components/stage/DiagnosticsView.jsx
// Painel de Diagnóstico dos Sistemas + Telemetria de Ações do Bastian.
import React, { useEffect, useState } from 'react';
import {
  Activity, CheckCircle2, AlertCircle, Trash2, Radio, Bell, Calendar,
  Cloud, PictureInPicture2, Cpu, Volume2, Monitor
} from 'lucide-react';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import { useUiStore } from '../../store/useUiStore';
import { useGoogleCalendarStore } from '../../store/useGoogleCalendarStore';
import { isWakeWordSupported } from '../../services/wakeWordService';
import { isDocumentPiPSupported, isPiPOpen } from '../../services/pipService';
import { isDesktopApp, getDesktopInfo } from '../../services/desktopBridge';

const formatTime = (iso) => {
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '--:--';
  }
};

export default function DiagnosticsView() {
  const logs = useTelemetryStore((s) => s.logs);
  const clearLogs = useTelemetryStore((s) => s.clearLogs);
  const hudSoundEnabled = useUiStore((s) => s.hudSoundEnabled);
  const gcalConnected = useGoogleCalendarStore((s) => Boolean(s.accessToken));
  const [desktopInfo, setDesktopInfo] = useState(null);

  useEffect(() => {
    if (!isDesktopApp()) return;
    getDesktopInfo()
      .then((info) => setDesktopInfo(info))
      .catch(() => {});
  }, []);

  const pushPermission =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const wakeOk = isWakeWordSupported();
  const pipSupported = isDocumentPiPSupported();
  const pipActive = isPiPOpen();
  const desktopActive = isDesktopApp();

  const modules = [
    {
      name: 'Bastian Desktop (Tauri)',
      icon: Monitor,
      status: desktopActive
        ? `NATIVO${desktopInfo?.version ? ` v${desktopInfo.version}` : ''}${desktopInfo?.activeShortcut ? ` · ${desktopInfo.activeShortcut}` : ''}`
        : 'WEB / PWA',
      ok: desktopActive
    },
    {
      name: 'Núcleo Gemini IA',
      icon: Cpu,
      status: isOnline ? 'ONLINE' : 'OFFLINE',
      ok: isOnline
    },
    {
      name: 'Cloud & Realtime',
      icon: Cloud,
      status: isOnline ? 'SYNCED' : 'LOCAL',
      ok: isOnline
    },
    {
      name: 'Push Notifications',
      icon: Bell,
      status: pushPermission === 'granted' ? 'ATIVO' : pushPermission === 'denied' ? 'BLOQUEADO' : 'PENDENTE',
      ok: pushPermission === 'granted'
    },
    {
      name: 'Google Calendar',
      icon: Calendar,
      status: gcalConnected ? 'CONECTADO' : 'STANDBY',
      ok: gcalConnected
    },
    {
      name: 'Wake Word Local',
      icon: Radio,
      status: wakeOk ? 'DISPONÍVEL' : 'INDISPONÍVEL',
      ok: wakeOk
    },
    {
      name: 'Janela Flutuante',
      icon: PictureInPicture2,
      status: desktopActive ? 'MINI NATIVA' : pipActive ? 'ABERTA' : pipSupported ? 'PRONTO' : 'DESKTOP ONLY',
      ok: desktopActive || pipSupported
    },
    {
      name: 'Sound Design HUD',
      icon: Volume2,
      status: hudSoundEnabled ? 'LIGADO' : 'MUDO',
      ok: hudSoundEnabled
    }
  ];

  return (
    <div className="space-y-4">
      {/* Grid de saúde dos módulos */}
      <div className="grid grid-cols-1 gap-2">
        {modules.map((mod) => {
          const Icon = mod.icon;
          return (
            <div
              key={mod.name}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-white/10"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Icon className={`w-3.5 h-3.5 ${mod.ok ? 'text-cyan-400' : 'text-slate-500'}`} />
                {mod.name}
              </span>
              <span
                className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                  mod.ok
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                {mod.status}
              </span>
            </div>
          );
        })}
      </div>

      {/* Registro de Missões / Telemetria */}
      <div className="space-y-2 pt-2 border-t border-white/10">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-400" /> Registro de Telemetria ({logs.length})
          </h4>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={clearLogs}
              className="text-[10px] font-semibold text-slate-500 hover:text-rose-400 inline-flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3 h-3" /> Limpar
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <div className="text-xs text-slate-500 bg-black/25 border border-white/5 rounded-xl p-3 text-center">
            Nenhuma execução registrada ainda nesta sessão.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-1">
            {logs.slice(0, 15).map((entry) => (
              <div
                key={entry.id}
                className="px-3 py-2 rounded-xl bg-black/35 border border-white/5 text-[11px] space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-cyan-300 flex items-center gap-1.5 truncate">
                    {entry.status === 'error' ? (
                      <AlertCircle className="w-3 h-3 text-rose-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    )}
                    <span className="truncate">{entry.name}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 shrink-0">
                    {formatTime(entry.ts)}
                  </span>
                </div>
                {entry.summary && <p className="text-slate-400 truncate pl-4">{entry.summary}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
