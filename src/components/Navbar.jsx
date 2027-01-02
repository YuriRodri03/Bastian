import React, { useState, useEffect, useRef } from 'react';
import {
  Target, Dumbbell, Command, User, LogOut, Wallet, LayoutDashboard,
  Bell, BellRing, BellOff, Search, Download, Upload, Brain, MessageSquareText,
  Volume2, VolumeX, Monitor, PictureInPicture2, Activity, Pin, Power, Minimize2
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { useFinanceStore } from '../store/useFinanceStore';
import { useAgendaStore } from '../store/useAgendaStore';
import { useInboxStore } from '../store/useInboxStore';
import { useKanbanStore } from '../store/useKanbanStore';
import { useFitnessStore } from '../store/useFitnessStore';
import { useMemoryStore } from '../store/useMemoryStore';
import { useBudgetStore } from '../store/useBudgetStore';
import { useGoalStore } from '../store/useGoalStore';
import { useHabitStore } from '../store/useHabitStore';
import { usePomodoroStore } from '../store/usePomodoroStore';
import { useWorkoutLoadStore } from '../store/useWorkoutLoadStore';
import { useStageStore } from '../store/useStageStore';
import { useUiStore } from '../store/useUiStore';
import { getLocalTodayISO } from '../store/storeHelpers';
import { buildFullBackupJSON, downloadFile } from '../utils/exportData';
import { parseAndValidateBackupJSON, restoreBackupPayload } from '../utils/restoreBackup';
import { openFloatingPiP, isDocumentPiPSupported } from '../services/pipService';
import {
  isDesktopApp,
  getDesktopInfo,
  toggleDesktopAlwaysOnTop,
  setDesktopAutostart,
  hideDesktopToTray,
  minimizeDesktopWindow,
  openQuickBar,
  DESKTOP_RELEASE_URL
} from '../services/desktopBridge';
import { toast } from 'react-hot-toast';
import { registrarPushNoCelular } from '../services/pushService';

export default function Navbar() {
  const location = useLocation();
  const { user, signOut } = useAuthStore();
  const memoriesCount = useMemoryStore((s) => s.memories.length);
  const openMemoryModal = useUiStore((s) => s.openMemoryModal);
  const openChatDrawer = useUiStore((s) => s.openChatDrawer);
  const openHudMode = useUiStore((s) => s.openHudMode);
  const hudSoundEnabled = useUiStore((s) => s.hudSoundEnabled);
  const toggleHudSound = useUiStore((s) => s.toggleHudSound);

  const [pushStatus, setPushStatus] = useState('default');
  const [profileOpen, setProfileOpen] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [desktopInfo, setDesktopInfo] = useState(null);
  const desktopNative = isDesktopApp();
  const profileRef = useRef(null);
  const restoreInputRef = useRef(null);

  useEffect(() => {
    if (!desktopNative || !profileOpen) return;
    getDesktopInfo()
      .then((info) => setDesktopInfo(info))
      .catch(() => {});
  }, [desktopNative, profileOpen]);

  useEffect(() => {
    if ('Notification' in window) {
      setPushStatus(Notification.permission);
    }
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [profileOpen]);

  const handleAtivarPush = async () => {
    if (!user) return;

    if (pushStatus === 'granted') {
      const sync = await registrarPushNoCelular();
      if (sync.ok) {
        toast('Os protocolos de notificação já estão ativos e sincronizados, senhor.', {
          icon: '✅',
          style: { background: '#064e3b', color: '#34d399', border: '1px solid #059669' }
        });
      } else {
        toast.error('Não foi possível sincronizar este dispositivo para notificações.');
      }
      return;
    }

    if (pushStatus === 'denied') {
      toast.error('O navegador bloqueou as notificações. O senhor precisa liberar no cadeado ao lado da URL.', {
        style: { background: '#4c0519', color: '#f43f5e', border: '1px solid #e11d48' }
      });
      return;
    }

    const resultado = await registrarPushNoCelular();
    if ('Notification' in window) {
      setPushStatus(Notification.permission);
    }

    if (resultado.ok) {
      toast.success('Protocolos de notificação do Bastian ativados!', {
        icon: '🔔',
        style: {
          background: '#083344',
          color: '#22d3ee',
          border: '1px solid #06b6d4'
        }
      });
    } else if (resultado.motivo === 'nao_suportado') {
      toast.error('Este navegador não suporta Web Push (no iPhone, instale o app na Tela de Início).');
    } else if (resultado.motivo === 'bloqueado') {
      toast.error('O navegador bloqueou as notificações. Libere nas configurações do site.');
    } else if (resultado.motivo === 'negado') {
      toast('Permissão de notificação não concedida.');
    } else {
      toast.error('Houve uma falha de comunicação nos protocolos.');
    }
  };

  const chatDrawerOpen = useUiStore((s) => s.chatDrawerOpen);
  const closeChatDrawer = useUiStore((s) => s.closeChatDrawer);

  const isActive = (paths) => paths.includes(location.pathname);

  return (
    <>
      <nav className="sticky top-0 z-50 w-full bg-slate-950/85 backdrop-blur-md border-b border-slate-800/90">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2">

            {/* 1. LOGO E MARCA */}
            <Link to="/" className="flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-85 shrink-0">
              <div className="bg-indigo-500/20 p-1.5 sm:p-2 rounded-lg border border-indigo-500/30">
                <Command className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />
              </div>
              <span className="font-bold text-white text-base sm:text-lg tracking-tight">
                <span className="md:hidden">Bastian</span>
                <span className="hidden md:inline">Centro de Comando</span>
              </span>
            </Link>

            {/* 2. NAVEGAÇÃO CENTRAL (Desktop / Tablet md+) */}
            <div className="hidden md:flex bg-slate-900 p-1 rounded-xl border border-slate-700/50 shadow-inner">
              <Link
                to="/dashboard"
                className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isActive(['/', '/dashboard'])
                    ? 'bg-slate-800 text-cyan-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span>Dashboard</span>
              </Link>

              <Link
                to="/financeiro"
                className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isActive(['/financeiro'])
                    ? 'bg-slate-800 text-emerald-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <Wallet className="w-4 h-4 shrink-0" />
                <span>Financeiro</span>
              </Link>

              <Link
                to="/agenda"
                className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isActive(['/agenda'])
                    ? 'bg-slate-800 text-indigo-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <Target className="w-4 h-4 shrink-0" />
                <span>Agenda</span>
              </Link>

              <Link
                to="/treino"
                className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isActive(['/treino', '/academia'])
                    ? 'bg-slate-800 text-cyan-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <Dumbbell className="w-4 h-4 shrink-0" />
                <span>Treino</span>
              </Link>
            </div>

            {/* 3. AÇÕES GLOBAIS E CONTA */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('bastian:open-command-palette'))}
                title="Busca global e comando rápido (Ctrl+K)"
                aria-label="Abrir busca e comando rápido (Ctrl+K)"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/70 text-slate-400 hover:text-cyan-300 transition-colors"
              >
                <Search className="w-4 h-4" />
                <span className="hidden lg:inline text-[11px] font-mono text-slate-500">Ctrl K</span>
              </button>

              <button
                type="button"
                onClick={() => (chatDrawerOpen ? closeChatDrawer() : openChatDrawer())}
                title="Chat Silencioso com Bastian IA (Ctrl+Shift+B)"
                aria-label="Abrir chat silencioso com Bastian IA"
                className={`hidden md:flex items-center justify-center p-2 rounded-lg border transition-colors ${
                  chatDrawerOpen
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                    : 'text-cyan-300/85 hover:text-cyan-200 hover:bg-cyan-950/50 border-transparent hover:border-cyan-800/50'
                }`}
              >
                <MessageSquareText className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={openMemoryModal}
                title={`Memórias do Bastian (${memoriesCount})`}
                aria-label={`Abrir memórias do Bastian (${memoriesCount})`}
                className="relative flex items-center justify-center p-2 rounded-lg text-cyan-400/80 hover:text-cyan-300 hover:bg-cyan-950/50 border border-transparent hover:border-cyan-800/50 transition-colors"
              >
                <Brain className="w-4 h-4 sm:w-5 sm:h-5" />
                {memoriesCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-cyan-500 text-slate-950 text-[9px] font-bold flex items-center justify-center">
                    {memoriesCount > 99 ? '99+' : memoriesCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleAtivarPush}
                title={pushStatus === 'granted' ? 'Notificações Ativas' : 'Ativar Notificações do Bastian'}
                aria-label={pushStatus === 'granted' ? 'Notificações Ativas' : 'Ativar Notificações do Bastian'}
                className={`hidden sm:flex items-center justify-center p-2 rounded-lg transition-all duration-300 border ${
                  pushStatus === 'granted'
                    ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20'
                    : pushStatus === 'denied'
                    ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
                    : 'text-cyan-400/70 hover:text-cyan-400 hover:bg-cyan-950/50 border-transparent hover:border-cyan-800/50'
                }`}
              >
                {pushStatus === 'granted' ? (
                  <BellRing className="w-5 h-5" />
                ) : pushStatus === 'denied' ? (
                  <BellOff className="w-5 h-5" />
                ) : (
                  <Bell className="w-5 h-5 animate-pulse" />
                )}
              </button>

              {/* Menu da Conta (visível no desktop E no mobile — inclui Push, Memórias, Backup e Sair) */}
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((open) => !open)}
                  title={user?.email || 'Conta'}
                  aria-label="Menu da conta"
                  aria-expanded={profileOpen}
                  className={`flex items-center gap-2 p-2 rounded-lg border transition-colors ${
                    profileOpen
                      ? 'bg-slate-800 text-white border-slate-700'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border-transparent'
                  }`}
                >
                  <User className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-3 space-y-1.5 z-50">
                    <div className="px-2 py-1.5 border-b border-slate-800">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Conta conectada</p>
                      <p className="text-xs text-slate-200 truncate mt-0.5">{user?.email || 'Usuário'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        handleAtivarPush();
                      }}
                      className="w-full px-2 py-1.5 flex items-center justify-between text-xs text-slate-300 hover:bg-slate-800/80 rounded-lg transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        {pushStatus === 'granted' ? (
                          <BellRing className="w-3.5 h-3.5 text-emerald-400" />
                        ) : pushStatus === 'denied' ? (
                          <BellOff className="w-3.5 h-3.5 text-rose-400" />
                        ) : (
                          <Bell className="w-3.5 h-3.5 text-cyan-400" />
                        )}
                        Notificações Push
                      </span>
                      <span className={pushStatus === 'granted' ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                        {pushStatus === 'granted' ? 'Ativas' : pushStatus === 'denied' ? 'Bloqueadas' : 'Ativar'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleHudSound();
                        toast.success(
                          !hudSoundEnabled ? 'Sons do HUD ativados.' : 'Sons do HUD silenciados.'
                        );
                      }}
                      className="w-full px-2 py-1.5 flex items-center justify-between text-xs text-slate-300 hover:bg-slate-800/80 rounded-lg transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        {hudSoundEnabled ? (
                          <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        Sons do HUD
                      </span>
                      <span className={hudSoundEnabled ? 'text-cyan-400 font-medium' : 'text-slate-500'}>
                        {hudSoundEnabled ? 'Ligado' : 'Mudo'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        openHudMode();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Monitor className="w-3.5 h-3.5" />
                        Modo HUD (Tela Cheia)
                      </span>
                      <span className="font-mono text-[9px] text-slate-500">⇧⌃H</span>
                    </button>
                    {isDocumentPiPSupported() && (
                      <button
                        type="button"
                        onClick={async () => {
                          setProfileOpen(false);
                          const res = await openFloatingPiP();
                          if (!res.ok) toast.error(res.message);
                          else toast.success('Mini-janela flutuante do Bastian aberta!');
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-500/10 rounded-lg transition-colors"
                      >
                        <PictureInPicture2 className="w-3.5 h-3.5" />
                        Janela Flutuante (Sempre no Topo)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        useStageStore.getState().openStage('diagnostics', {}, 'Diagnóstico dos Sistemas');
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/10 rounded-lg transition-colors"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      Diagnóstico &amp; Telemetria
                    </button>

                    {desktopNative ? (
                      <div className="pt-1.5 mt-1 border-t border-slate-800 space-y-1">
                        <div className="px-2 py-0.5 flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400/90 font-semibold">
                            Bastian Desktop{desktopInfo?.version ? ` v${desktopInfo.version}` : ''}
                          </span>
                          <span className="text-[9px] font-mono text-slate-500">
                            {desktopInfo?.activeShortcut || 'Alt+Space'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const next = await toggleDesktopAlwaysOnTop();
                              setDesktopInfo((prev) => (prev ? { ...prev, alwaysOnTop: next } : prev));
                              toast.success(next ? 'Janela fixada sempre no topo.' : 'Janela desafixada do topo.');
                            } catch (err) {
                              toast.error(err?.message || 'Erro ao alterar Sempre no Topo.');
                            }
                          }}
                          className="w-full px-2 py-1.5 flex items-center justify-between text-xs text-slate-300 hover:bg-slate-800/80 rounded-lg transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <Pin className="w-3.5 h-3.5 text-cyan-400" />
                            Sempre no Topo
                          </span>
                          <span className={desktopInfo?.alwaysOnTop ? 'text-cyan-400 font-medium' : 'text-slate-500'}>
                            {desktopInfo?.alwaysOnTop ? 'Ativo' : 'Off'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const next = await setDesktopAutostart(!desktopInfo?.autostartEnabled);
                              setDesktopInfo((prev) => (prev ? { ...prev, autostartEnabled: next } : prev));
                              toast.success(
                                next
                                  ? 'Bastian vai iniciar junto com o Windows.'
                                  : 'Inicialização automática desativada.'
                              );
                            } catch (err) {
                              toast.error(err?.message || 'Erro ao alterar inicialização automática.');
                            }
                          }}
                          className="w-full px-2 py-1.5 flex items-center justify-between text-xs text-slate-300 hover:bg-slate-800/80 rounded-lg transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <Power className="w-3.5 h-3.5 text-emerald-400" />
                            Iniciar com Windows
                          </span>
                          <span className={desktopInfo?.autostartEnabled ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                            {desktopInfo?.autostartEnabled ? 'Ativo' : 'Off'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setProfileOpen(false);
                            try {
                              await openQuickBar('expand');
                            } catch (err) {
                              toast.error(err?.message || 'Não foi possível abrir a Mini-Janela.');
                            }
                          }}
                          className="w-full px-2 py-1.5 flex items-center justify-between text-xs text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <Command className="w-3.5 h-3.5" />
                            Mini-Janela Flutuante
                          </span>
                          <span className="font-mono text-[9px] text-slate-500">
                            {desktopInfo?.activeShortcut || 'Alt+Espaço'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setProfileOpen(false);
                            try {
                              await minimizeDesktopWindow();
                            } catch (err) {
                              toast.error(err?.message || 'Não foi possível minimizar.');
                            }
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800/80 rounded-lg transition-colors"
                        >
                          <Minimize2 className="w-3.5 h-3.5 text-sky-400" />
                          Minimizar para Mini-Janela
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setProfileOpen(false);
                            try {
                              await hideDesktopToTray();
                            } catch (err) {
                              toast.error(err?.message || 'Não foi possível ocultar na bandeja.');
                            }
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800/80 rounded-lg transition-colors"
                        >
                          <Minimize2 className="w-3.5 h-3.5 text-slate-400" />
                          Ocultar na Bandeja
                        </button>
                      </div>
                    ) : (
                      <a
                        href={DESKTOP_RELEASE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setProfileOpen(false)}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/10 rounded-lg transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Download className="w-3.5 h-3.5" />
                          Baixar Bastian Desktop
                        </span>
                        <span className="font-mono text-[9px] text-slate-500">Windows</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        openMemoryModal();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Brain className="w-3.5 h-3.5" />
                        Memórias do Bastian
                      </span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                        {memoriesCount}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const json = buildFullBackupJSON({
                          transactions: useFinanceStore.getState().transactions,
                          agendaItems: useAgendaStore.getState().agendaItems,
                          inboxTasks: useInboxStore.getState().inboxTasks,
                          kanbanTasks: useKanbanStore.getState().tasks,
                          healthLogs: useFitnessStore.getState().healthLogs,
                          fichasTreino: useFitnessStore.getState().fichasTreino,
                          budgets: useBudgetStore.getState().budgets,
                          goals: useGoalStore.getState().goals,
                          habits: useHabitStore.getState().habits,
                          focusSessions: usePomodoroStore.getState().focusSessions,
                          workoutLoads: useWorkoutLoadStore.getState().sessions
                        });
                        downloadFile(json, `bastian-backup-${getLocalTodayISO()}.json`, 'application/json;charset=utf-8');
                        toast.success('Backup completo baixado em JSON!');
                        setProfileOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Baixar backup (JSON)
                    </button>
                    <button
                      type="button"
                      disabled={restoringBackup}
                      onClick={() => restoreInputRef.current?.click()}
                      className="w-full flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/10 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {restoringBackup ? 'Restaurando backup...' : 'Restaurar backup (JSON)'}
                    </button>
                    <div className="pt-1 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          signOut?.();
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sair da conta
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setRestoringBackup(true);
                  const toastId = toast.loading('Validando e restaurando backup JSON...');
                  try {
                    const text = await file.text();
                    const parsed = parseAndValidateBackupJSON(text);
                    const result = await restoreBackupPayload(parsed, {
                      financeStore: useFinanceStore.getState(),
                      agendaStore: useAgendaStore.getState(),
                      inboxStore: useInboxStore.getState(),
                      kanbanStore: useKanbanStore.getState(),
                      fitnessStore: useFitnessStore.getState(),
                      budgetStore: useBudgetStore.getState(),
                      goalStore: useGoalStore.getState(),
                      habitStore: useHabitStore.getState(),
                      pomodoroStore: usePomodoroStore.getState(),
                      workoutLoadStore: useWorkoutLoadStore.getState()
                    });
                    toast.success(
                      `Backup restaurado: ${result.totalRestored} item(ns) importado(s)${
                        result.totalSkipped > 0 ? ` (${result.totalSkipped} já existente(s) pulado(s))` : ''
                      }.`,
                      { id: toastId, duration: 5000 }
                    );
                    setProfileOpen(false);
                  } catch (err) {
                    toast.error(err?.message || 'Erro ao restaurar arquivo de backup.', { id: toastId });
                  } finally {
                    setRestoringBackup(false);
                  }
                }}
              />
            </div>

          </div>
        </div>
      </nav>

      {/* BARRA INFERIOR ESTILO APP NATIVO (Mobile < md) */}
      <nav
        aria-label="Navegação principal mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/92 backdrop-blur-xl border-t border-slate-800/90 px-2 pt-1.5 pb-safe"
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          <Link
            to="/dashboard"
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
              isActive(['/', '/dashboard']) ? 'text-cyan-400 bg-cyan-500/10' : 'text-slate-400'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Início</span>
          </Link>

          <Link
            to="/financeiro"
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
              isActive(['/financeiro']) ? 'text-emerald-400 bg-emerald-500/10' : 'text-slate-400'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>Finanças</span>
          </Link>

          <Link
            to="/agenda"
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
              isActive(['/agenda']) ? 'text-indigo-400 bg-indigo-500/10' : 'text-slate-400'
            }`}
          >
            <Target className="w-4 h-4" />
            <span>Agenda</span>
          </Link>

          <Link
            to="/treino"
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
              isActive(['/treino', '/academia']) ? 'text-cyan-400 bg-cyan-500/10' : 'text-slate-400'
            }`}
          >
            <Dumbbell className="w-4 h-4" />
            <span>Treino</span>
          </Link>

          <button
            type="button"
            onClick={() => (chatDrawerOpen ? closeChatDrawer() : openChatDrawer())}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
              chatDrawerOpen ? 'text-cyan-300 bg-cyan-500/15' : 'text-slate-400'
            }`}
          >
            <MessageSquareText className="w-4 h-4" />
            <span>Chat IA</span>
          </button>
        </div>
      </nav>
    </>
  );
}