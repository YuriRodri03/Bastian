// src/components/JarvisHudOverlay.jsx
// Modo HUD / Desk Mode em Tela Cheia estilo J.A.R.V.I.S. (Ctrl+Shift+H ou /?hud=1).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  X, Mic, MessageSquareText, PictureInPicture2, Activity,
  Sun, Timer, Dumbbell, Moon, Play, Pause, RotateCcw, Check, Pencil, Flame, Calendar, AlertTriangle
} from 'lucide-react';
import { useUiStore } from '../store/useUiStore';
import {
  usePomodoroStore,
  formatPomodoroTime,
  parsePomodoroDurationInput
} from '../store/usePomodoroStore';
import { useHabitStore } from '../store/useHabitStore';
import { useAgendaStore } from '../store/useAgendaStore';
import { useFinanceStore } from '../store/useFinanceStore';
import { useInboxStore } from '../store/useInboxStore';
import { useFitnessStore } from '../store/useFitnessStore';
import { useBudgetStore } from '../store/useBudgetStore';
import { useTelemetryStore } from '../store/useTelemetryStore';
import { useStageStore } from '../store/useStageStore';
import { gerarInsightsCruzados } from '../services/bastian/briefingEngine';
import { executeProtocol } from '../services/bastian/protocolEngine';
import { openFloatingPiP, isDocumentPiPSupported } from '../services/pipService';
import { playHudActivate } from '../services/hudAudio';

const getTodayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function JarvisHudOverlay() {
  const isOpen = useUiStore((s) => s.hudModeOpen);
  const closeHudMode = useUiStore((s) => s.closeHudMode);
  const openChatDrawer = useUiStore((s) => s.openChatDrawer);

  const pomodoroMode = usePomodoroStore((s) => s.pomodoroMode);
  const timeLeft = usePomodoroStore((s) => s.timeLeft);
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const focusTag = usePomodoroStore((s) => s.focusTag);
  const toggleRunning = usePomodoroStore((s) => s.toggleRunning);
  const resetTimer = usePomodoroStore((s) => s.resetTimer);
  const switchMode = usePomodoroStore((s) => s.switchMode);
  const setCustomDuration = usePomodoroStore((s) => s.setCustomDuration);

  const habits = useHabitStore((s) => s.habits);
  const toggleHabitDay = useHabitStore((s) => s.toggleHabitDay);
  const agendaItems = useAgendaStore((s) => s.agendaItems);
  const transactions = useFinanceStore((s) => s.transactions);
  const inboxTasks = useInboxStore((s) => s.inboxTasks);
  const healthLogs = useFitnessStore((s) => s.healthLogs);
  const fichasTreino = useFitnessStore((s) => s.fichasTreino);
  const budgets = useBudgetStore((s) => s.budgets);
  const telemetryLogs = useTelemetryStore((s) => s.logs);

  const [now, setNow] = useState(() => new Date());
  const [isEditingTime, setIsEditingTime] = useState(false);
  const [editMins, setEditMins] = useState('25');
  const [editSecs, setEditSecs] = useState('00');
  const audioLevelRef = useRef(0.12);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    playHudActivate();
    const clockId = setInterval(() => setNow(new Date()), 1000);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (isEditingTime) setIsEditingTime(false);
        else closeHudMode();
      }
    };
    const onAudio = (ev) => {
      const lvl = Number(ev?.detail?.level);
      if (Number.isFinite(lvl)) audioLevelRef.current = Math.max(0.08, Math.min(1, lvl));
    };

    window.addEventListener('keydown', onKey);
    window.addEventListener('bastian:audio-meter', onAudio);
    return () => {
      clearInterval(clockId);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('bastian:audio-meter', onAudio);
    };
  }, [isOpen, isEditingTime, closeHudMode]);

  // Núcleo holográfico animado em Canvas (anéis orbitais + ondas reativas ao áudio)
  useEffect(() => {
    if (!isOpen) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = null;
    let angle = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const lvl = audioLevelRef.current;
      // Decaimento suave quando em repouso
      audioLevelRef.current = Math.max(0.12, lvl * 0.94);

      ctx.clearRect(0, 0, w, h);

      // Brilho radial de fundo
      const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 115 + lvl * 28);
      glow.addColorStop(0, `rgba(34, 211, 238, ${0.32 + lvl * 0.35})`);
      glow.addColorStop(0.55, 'rgba(99, 102, 241, 0.14)');
      glow.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 130, 0, Math.PI * 2);
      ctx.fill();

      // Anel externo tracejado rotativo
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Anel médio contra-rotativo
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-angle * 1.45);
      ctx.strokeStyle = 'rgba(129, 140, 248, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([28, 16, 6, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Barras radiais reativas ao som
      const bars = 36;
      for (let i = 0; i < bars; i += 1) {
        const theta = (i / bars) * Math.PI * 2 + angle * 0.6;
        const wave = Math.sin(angle * 4 + i * 0.7) * 0.5 + 0.5;
        const barLen = 6 + (lvl * 26 * (0.45 + wave * 0.75));
        const r1 = 50;
        const r2 = r1 + barLen;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(34, 211, 238, 0.8)' : 'rgba(129, 140, 248, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(theta) * r1, cy + Math.sin(theta) * r1);
        ctx.lineTo(cx + Math.cos(theta) * r2, cy + Math.sin(theta) * r2);
        ctx.stroke();
      }

      // Núcleo central
      ctx.fillStyle = 'rgba(6, 182, 212, 0.2)';
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 40 + lvl * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      angle += 0.008 + lvl * 0.025;
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isOpen]);

  const todayISO = getTodayISO();

  const nextEvent = useMemo(() => {
    const hhmm = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return (agendaItems || [])
      .filter((e) => String(e.date || '').slice(0, 10) === todayISO && (!e.time || e.time >= hhmm))
      .sort((a, b) => (a.time || '24:00').localeCompare(b.time || '24:00'))[0] || null;
  }, [agendaItems, todayISO, now]);

  const insights = useMemo(
    () => gerarInsightsCruzados({ transactions, agendaItems, inboxTasks, healthLogs, fichasTreino, budgets }).slice(0, 3),
    [transactions, agendaItems, inboxTasks, healthLogs, fichasTreino, budgets]
  );

  const habitsDone = habits.filter((h) => (h.completedDates || []).includes(todayISO)).length;

  if (!isOpen) return null;

  const handleRunProtocol = async (id) => {
    const res = await executeProtocol(id);
    if (res?.status === 'sucesso') {
      toast.success(res.mensagem);
      if (id !== 'foco') closeHudMode();
    }
  };

  const handleOpenPiP = async () => {
    const res = await openFloatingPiP();
    if (!res.ok) toast.error(res.message);
    else toast.success('Mini-janela flutuante do Bastian aberta!');
  };

  const handleOpenDiagnostics = () => {
    closeHudMode();
    useStageStore.getState().openStage('diagnostics', {}, 'Diagnóstico dos Sistemas');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo HUD J.A.R.V.I.S. em Tela Cheia"
      className="fixed inset-0 z-50 bg-slate-950/96 backdrop-blur-2xl flex flex-col justify-between p-4 sm:p-8 overflow-y-auto"
    >
      {/* Grade de fundo holográfica */}
      <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(to_right,#06b6d40d_1px,transparent_1px),linear-gradient(to_bottom,#06b6d40d_1px,transparent_1px)] bg-[size:3rem_3rem]" />

      {/* Topo do HUD */}
      <header className="relative z-10 flex items-center justify-between gap-4 max-w-7xl w-full mx-auto">
        <div className="flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_#22d3ee] animate-pulse" />
          <div>
            <div className="font-mono text-xs font-bold tracking-[0.28em] text-cyan-300 uppercase">
              BASTIAN OS · DESK HUD
            </div>
            <div className="text-[11px] text-slate-400 capitalize">
              {now.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isDocumentPiPSupported() && (
            <button
              type="button"
              onClick={handleOpenPiP}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-200 text-xs font-bold transition-all"
            >
              <PictureInPicture2 className="w-4 h-4" /> Janela Flutuante
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenDiagnostics}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-bold transition-all"
          >
            <Activity className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">Diagnóstico</span>
          </button>
          <button
            type="button"
            onClick={closeHudMode}
            aria-label="Sair do Modo HUD"
            className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 text-slate-300 hover:text-rose-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Corpo central em 3 colunas */}
      <div className="relative z-10 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-center my-6">
        {/* Esquerda: Pomodoro + Próximo Compromisso + Hábitos */}
        <div className="lg:col-span-4 space-y-4">
          <div className="surface-primary rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-300 uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <Timer className="w-4 h-4" /> Deep Work · {focusTag}
              </span>
              <span className="font-mono text-[10px] text-slate-400">{isRunning ? 'ATIVO' : 'STANDBY'}</span>
            </div>

            <div className="grid grid-cols-3 gap-1 bg-black/35 p-1 rounded-xl border border-white/5">
              {[
                { id: 'foco', label: 'Foco' },
                { id: 'pausa_curta', label: 'Curta' },
                { id: 'pausa_longa', label: 'Longa' }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setIsEditingTime(false);
                    switchMode(m.id);
                  }}
                  className={`py-1 rounded-lg text-[10px] font-bold transition-all ${
                    pomodoroMode === m.id
                      ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/35'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              {isEditingTime ? (
                <div
                  className="flex items-center gap-1.5"
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                      setCustomDuration(parsePomodoroDurationInput(editMins, editSecs));
                      setIsEditingTime(false);
                    }
                  }}
                >
                  <input
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    aria-label="Minutos do Pomodoro na HUD"
                    maxLength={3}
                    value={editMins}
                    onChange={(e) => setEditMins(e.target.value.replace(/\D/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setCustomDuration(parsePomodoroDurationInput(editMins, editSecs));
                        setIsEditingTime(false);
                      } else if (e.key === 'Escape') {
                        e.stopPropagation();
                        setIsEditingTime(false);
                      }
                    }}
                    className="w-14 py-1 bg-black/50 border border-indigo-400/60 rounded-xl font-mono text-2xl font-bold text-center text-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
                    placeholder="25"
                  />
                  <span className="font-mono text-2xl font-bold text-indigo-400/60">:</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Segundos do Pomodoro na HUD"
                    maxLength={2}
                    value={editSecs}
                    onChange={(e) => {
                      let val = e.target.value.replace(/\D/g, '');
                      if (parseInt(val, 10) > 59) val = '59';
                      setEditSecs(val);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setCustomDuration(parsePomodoroDurationInput(editMins, editSecs));
                        setIsEditingTime(false);
                      } else if (e.key === 'Escape') {
                        e.stopPropagation();
                        setIsEditingTime(false);
                      }
                    }}
                    className="w-12 py-1 bg-black/50 border border-indigo-400/60 rounded-xl font-mono text-2xl font-bold text-center text-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
                    placeholder="00"
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setCustomDuration(parsePomodoroDurationInput(editMins, editSecs));
                      setIsEditingTime(false);
                    }}
                    title="Confirmar tempo"
                    className="p-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200 transition-colors"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (isRunning) toggleRunning();
                    setEditMins(String(Math.floor(timeLeft / 60)).padStart(2, '0'));
                    setEditSecs(String(timeLeft % 60).padStart(2, '0'));
                    setIsEditingTime(true);
                  }}
                  title="Clique para editar o tempo do Pomodoro"
                  className="group inline-flex items-center gap-2 font-mono text-4xl font-bold text-white hover:text-indigo-200 transition-colors cursor-pointer"
                >
                  <span>{formatPomodoroTime(timeLeft)}</span>
                  <Pencil className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-300 transition-colors" />
                </button>
              )}

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (isEditingTime) {
                      setCustomDuration(parsePomodoroDurationInput(editMins, editSecs));
                      setIsEditingTime(false);
                    }
                    toggleRunning();
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/45 border border-indigo-400/40 text-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 transition-all"
                >
                  {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {isRunning ? 'Pausar' : 'Iniciar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingTime(false);
                    resetTimer();
                  }}
                  title="Resetar Pomodoro"
                  className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-400 hover:text-white transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Presets rápidos de duração */}
            <div className="flex items-center gap-1.5 pt-0.5">
              {(pomodoroMode === 'foco' ? [15, 25, 45, 60] : [5, 10, 15, 20]).map((mins) => {
                const secs = mins * 60;
                const active = !isRunning && timeLeft === secs;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setIsEditingTime(false);
                      setCustomDuration(secs);
                    }}
                    className={`flex-1 py-1 rounded-lg font-mono text-[10px] font-bold border transition-colors ${
                      active
                        ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                        : 'bg-black/25 border-white/5 text-slate-400 hover:text-white hover:border-white/15'
                    }`}
                  >
                    {mins}m
                  </button>
                );
              })}
            </div>
          </div>

          <div className="surface-secondary rounded-3xl p-5 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Próximo Compromisso
            </div>
            {nextEvent ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white truncate">{nextEvent.title}</span>
                {nextEvent.time && (
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
                    {String(nextEvent.time).slice(0, 5)}
                  </span>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Sem compromissos pendentes hoje.</p>
            )}
          </div>

          {habits.length > 0 && (
            <div className="surface-secondary rounded-3xl p-5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <span className="flex items-center gap-1.5"><Flame className="w-3.5 h-3.5" /> Hábitos de Hoje</span>
                <span className="font-mono">{habitsDone}/{habits.length}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {habits.slice(0, 6).map((h) => {
                  const done = (h.completedDates || []).includes(todayISO);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => toggleHabitDay(h.id, todayISO)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-all ${
                        done
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : 'bg-black/30 border-white/10 text-slate-300 hover:border-cyan-400/40'
                      }`}
                    >
                      {done ? '✓ ' : ''}{h.icon} {h.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Centro: Relógio + Núcleo Arc Holográfico */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center text-center">
          <div className="font-mono text-5xl sm:text-6xl font-extrabold text-white tracking-tight drop-shadow-[0_0_24px_rgba(34,211,238,0.35)]">
            {now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('bastian:toggle-voice'))}
            title="Clique para falar com o Bastian por voz"
            className="relative mt-4 group focus:outline-none"
          >
            <canvas ref={canvasRef} width={260} height={260} className="w-[230px] h-[230px] sm:w-[260px] sm:h-[260px]" />
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <Mic className="w-7 h-7 text-cyan-200 group-hover:scale-110 transition-transform" />
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-300 mt-1">
                FALAR
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              closeHudMode();
              openChatDrawer();
            }}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-400/40 text-xs font-semibold text-slate-200 transition-all"
          >
            <MessageSquareText className="w-3.5 h-3.5 text-cyan-300" />
            Abrir Chat Silencioso (Ctrl+Shift+B)
          </button>
        </div>

        {/* Direita: Radar Proativo + Telemetria Ao Vivo */}
        <div className="lg:col-span-4 space-y-4">
          <div className="surface-secondary rounded-3xl p-5 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Radar Proativo
            </div>
            {insights.length === 0 ? (
              <p className="text-xs text-slate-500">Todos os indicadores nominais.</p>
            ) : (
              insights.map((ins) => (
                <div key={ins.id} className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                  <div className="text-xs font-bold text-white">{ins.titulo}</div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{ins.detalhe}</p>
                </div>
              ))
            )}
          </div>

          <div className="surface-secondary rounded-3xl p-5 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" /> Telemetria Recente
            </div>
            {telemetryLogs.length === 0 ? (
              <p className="text-xs text-slate-500 font-mono">Aguardando execuções...</p>
            ) : (
              <div className="space-y-1 font-mono text-[11px]">
                {telemetryLogs.slice(0, 5).map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 text-slate-300">
                    <span className="truncate text-cyan-300">{l.name}</span>
                    <span className="text-[10px] text-slate-500 shrink-0">
                      {new Date(l.ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dock inferior de Protocolos 1-Clique */}
      <footer className="relative z-10 max-w-3xl w-full mx-auto flex flex-wrap items-center justify-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={() => handleRunProtocol('manha')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-xs font-bold transition-all"
        >
          <Sun className="w-4 h-4" /> Protocolo Manhã
        </button>
        <button
          type="button"
          onClick={() => handleRunProtocol('foco')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/35 text-indigo-200 text-xs font-bold transition-all"
        >
          <Timer className="w-4 h-4" /> Protocolo Foco
        </button>
        <button
          type="button"
          onClick={() => handleRunProtocol('treino')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-bold transition-all"
        >
          <Dumbbell className="w-4 h-4" /> Protocolo Treino
        </button>
        <button
          type="button"
          onClick={() => handleRunProtocol('encerrar_dia')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/35 text-purple-200 text-xs font-bold transition-all"
        >
          <Moon className="w-4 h-4" /> Encerrar Dia
        </button>
      </footer>
    </div>
  );
}
