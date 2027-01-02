// src/App.jsx
import React, { Component, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Toaster, toast } from 'react-hot-toast';
import { WifiOff } from 'lucide-react';
import { lazyWithRetry, isChunkLoadError, recoverFromStaleChunkOnce } from './utils/lazyWithRetry';

// IMPORTS DOS STORES ZUSTAND
import { useAuthStore } from './store/useAuthStore';
import { useAgendaStore } from './store/useAgendaStore';
import { useFinanceStore } from './store/useFinanceStore';
import { useInboxStore } from './store/useInboxStore';
import { useKanbanStore } from './store/useKanbanStore';
import { useFitnessStore } from './store/useFitnessStore';
import { useChatStore } from './store/useChatStore';
import { useStageStore } from './store/useStageStore';
import { useMemoryStore } from './store/useMemoryStore';
import { useUiStore } from './store/useUiStore';
import { usePomodoroStore, parsePomodoroControlAction } from './store/usePomodoroStore';

// IMPORT DOS SERVIÇOS (PUSH + REALTIME + PREFERENCES SYNC + PROTOCOLOS)
import { sincronizarPushSeJaPermitido } from './services/pushService';
import { iniciarRealtimeSync } from './services/realtimeSync';
import { startPreferencesSync, hydratePreferencesFromCloud } from './services/preferencesSync';
import { executeProtocol } from './services/bastian/protocolEngine';
import {
  isDesktopApp,
  isMiniWindowMode,
  subscribeDesktopActions,
  syncDesktopPomodoroState,
  subscribeDesktopPomodoroControl
} from './services/desktopBridge';

// IMPORTS DOS COMPONENTES GLOBAIS E PÁGINAS (CODE-SPLITTING)
import Login from './pages/Login';
import Navbar from './components/Navbar';
import BarraComandoIA from './components/BarraComandoIA';
import CommandPalette from './components/CommandPalette';
import FloatingPomodoro from './components/FloatingPomodoro';

const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const Financeiro = lazyWithRetry(() => import('./pages/Financeiro'));
const Agenda = lazyWithRetry(() => import('./pages/Agenda'));
const Treino = lazyWithRetry(() => import('./pages/Treino'));
const BastianStage = lazyWithRetry(() => import('./components/BastianStage'));
const MemoryModal = lazyWithRetry(() => import('./components/MemoryModal'));
const BastianChatDrawer = lazyWithRetry(() => import('./components/BastianChatDrawer'));
const JarvisHudOverlay = lazyWithRetry(() => import('./components/JarvisHudOverlay'));
const BastianMiniWidget = lazyWithRetry(() => import('./components/BastianMiniWidget'));

// =====================================================================
// 1. REGISTRO DO SERVICE WORKER (Bastian Notifier + Offline PWA)
// =====================================================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        console.log('Bastian Service Worker online. Escopo:', registration.scope);
      })
      .catch((error) => {
        console.error('Falha nos sistemas de service worker:', error);
      });
  });
}

// =====================================================================
// 2. ERROR BOUNDARY (Impede que um erro isolado derrube o app inteiro)
// =====================================================================
class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Erro inesperado na interface.' };
  }

  componentDidCatch(error, info) {
    console.error('[Bastian ErrorBoundary]', error, info);
    if (isChunkLoadError(error)) {
      recoverFromStaleChunkOnce();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[40vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md bg-slate-900/90 border border-rose-500/30 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h2 className="text-lg font-bold text-rose-300">Ops, algo quebrou nesta tela</h2>
            <p className="text-xs text-slate-400 font-mono break-words">{this.state.errorMessage}</p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, errorMessage: '' })}
                className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-xs font-bold transition-all"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-all"
              >
                Atualizar página
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function PageLoader() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-cyan-400 font-mono">
      <div className="w-8 h-8 border-2 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin" />
      <span className="text-xs tracking-widest uppercase text-cyan-500/70">Carregando módulo...</span>
    </div>
  );
}

function SystemNavigationBridge() {
  const navigate = useNavigate();
  const location = useLocation();

  // Atualiza contexto da tela atual automaticamente em cada mudança de rota
  useEffect(() => {
    const ROUTE_LABELS = {
      '/': 'Dashboard',
      '/dashboard': 'Dashboard',
      '/financeiro': 'Financeiro',
      '/agenda': 'Agenda',
      '/treino': 'Treino & Saúde'
    };
    const label = ROUTE_LABELS[location.pathname] || 'Bastian';
    useUiStore.getState().setActiveScreenContext({ path: location.pathname, label });
  }, [location.pathname]);

  useEffect(() => {
    const onNavigate = (event) => {
      const path = event?.detail?.path;
      if (typeof path === 'string' && path.startsWith('/')) {
        navigate(path);
      }
    };
    window.addEventListener('bastian:navigate', onNavigate);
    return () => window.removeEventListener('bastian:navigate', onNavigate);
  }, [navigate]);

  // Processa Deep Links do PWA (shortcuts, Siri/Google Assistant) e Web Share Target (?share_text=...)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (!params.toString()) return;

    const protocolParam = params.get('protocol');
    const chatParam = params.get('chat');
    const hudParam = params.get('hud');
    const voiceParam = params.get('voice');
    const shareTitle = params.get('share_title');
    const shareText = params.get('share_text');
    const shareUrl = params.get('share_url');

    let handled = false;

    if (protocolParam) {
      handled = true;
      executeProtocol(protocolParam).then((res) => {
        if (res?.status === 'sucesso') toast.success(res.mensagem);
      });
    } else if (shareTitle || shareText || shareUrl) {
      handled = true;
      const parts = [shareTitle, shareText, shareUrl].filter(Boolean).join('\n');
      useUiStore
        .getState()
        .openChatDrawer(
          `Recebi este conteúdo compartilhado de outro app. Analise e, se for gasto/tarefa/compromisso ou link útil, sugira ou registre no Bastian:\n\n${parts}`
        );
    } else if (chatParam) {
      handled = true;
      const initialPrompt = chatParam === '1' || chatParam === 'true' ? '' : chatParam;
      useUiStore.getState().openChatDrawer(initialPrompt);
    } else if (hudParam === '1' || hudParam === 'true') {
      handled = true;
      useUiStore.getState().openHudMode();
    } else if (voiceParam === '1' || voiceParam === 'true') {
      handled = true;
      window.dispatchEvent(new CustomEvent('bastian:start-voice'));
    }

    if (handled && typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState({}, '', location.pathname);
    }
  }, [location.pathname, location.search]);

  // Escuta comandos vindos da Bandeja do Windows e Atalhos Globais do Bastian Desktop (Tauri)
  useEffect(() => {
    return subscribeDesktopActions((action) => {
      if (action === 'voice') {
        window.dispatchEvent(new CustomEvent('bastian:start-voice'));
      } else if (action === 'hud') {
        useUiStore.getState().toggleHudMode();
      } else if (action.startsWith('protocol:')) {
        const protocol = action.slice('protocol:'.length);
        executeProtocol(protocol).then((res) => {
          if (res?.status === 'sucesso') toast.success(res.mensagem);
        });
      } else if (action === 'always_on_top:true') {
        toast.success('Bastian fixado sempre no topo.');
      } else if (action === 'always_on_top:false') {
        toast('Bastian desafixado do topo.', { icon: '📌' });
      }
    });
  }, []);

  return null;
}

function App() {
  const { user, initialize, isLoading } = useAuthStore();
  const isStageOpen = useStageStore((state) => state.isOpen);
  const isMemoryModalOpen = useUiStore((state) => state.memoryModalOpen);
  const isChatDrawerOpen = useUiStore((state) => state.chatDrawerOpen);
  const isHudModeOpen = useUiStore((state) => state.hudModeOpen);
  const miniMode = isMiniWindowMode();
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  // Atalhos globais: Ctrl+Shift+B (Chat Silencioso) e Ctrl+Shift+H (Modo HUD Tela Cheia)
  useEffect(() => {
    if (miniMode) return undefined;
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        const ui = useUiStore.getState();
        if (ui.chatDrawerOpen) ui.closeChatDrawer();
        else ui.openChatDrawer();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        useUiStore.getState().toggleHudMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [miniMode]);

  const fetchAgendaItems = useAgendaStore((state) => state.fetchAgendaItems);
  const fetchTransactions = useFinanceStore((state) => state.fetchTransactions);
  const fetchInboxTasks = useInboxStore((state) => state.fetchInboxTasks);
  const fetchKanbanTasks = useKanbanStore((state) => state.fetchKanbanTasks);
  const fetchHealthLogs = useFitnessStore((state) => state.fetchHealthLogs);
  const fetchMemoria = useChatStore((state) => state.fetchMemoria);
  const fetchMemories = useMemoryStore((state) => state.fetchMemories);

  // Monitor de conectividade (PWA offline/online)
  useEffect(() => {
    if (miniMode) return undefined;
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
      toast.success('Conexão restabelecida — sincronizando dados.');
      const activeUser = useAuthStore.getState().user;
      if (activeUser) {
        fetchAgendaItems?.();
        fetchTransactions?.();
        fetchInboxTasks?.();
        fetchKanbanTasks?.();
        fetchHealthLogs?.();
        fetchMemories?.();
        hydratePreferencesFromCloud(activeUser.id);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [miniMode, fetchAgendaItems, fetchTransactions, fetchInboxTasks, fetchKanbanTasks, fetchHealthLogs, fetchMemories]);

  // MOTOR 1: INICIALIZAÇÃO DE AUTENTICAÇÃO (com vigia único dentro do useAuthStore)
  useEffect(() => {
    initialize();
  }, [initialize]);

  // MOTOR 2: CARREGAMENTO GLOBAL DE DADOS, REALTIME SYNC E SINCRONIZAÇÃO DE PUSH
  // Não roda na Mini-Janela (?mode=mini) para evitar WebSocket Realtime e sincronizações duplicadas.
  useEffect(() => {
    if (!user || miniMode) return undefined;

    fetchAgendaItems?.();
    fetchTransactions?.();
    fetchInboxTasks?.();
    fetchKanbanTasks?.();
    fetchHealthLogs?.();
    fetchMemoria?.();
    fetchMemories?.();

    // Renova a inscrição push sem disparar popup automático bloqueado pelo navegador
    sincronizarPushSeJaPermitido();

    // Mantém celular e PC sincronizados em tempo real via Supabase Realtime + preferências JSONB
    const stopRealtime = iniciarRealtimeSync(user.id);
    const stopPrefsSync = startPreferencesSync(user.id);
    return () => {
      stopRealtime();
      stopPrefsSync();
    };
  }, [user, miniMode, fetchAgendaItems, fetchTransactions, fetchInboxTasks, fetchKanbanTasks, fetchHealthLogs, fetchMemoria, fetchMemories]);

  // Sincroniza Pomodoro em tempo real entre a janela principal e a Mini-Janela flutuante (Tauri Desktop)
  useEffect(() => {
    if (!isDesktopApp() || miniMode) return undefined;

    const pushState = (s) => {
      syncDesktopPomodoroState({
        timeLeft: s.timeLeft,
        isRunning: s.isRunning,
        targetEndTime: s.targetEndTime,
        pomodoroMode: s.pomodoroMode,
        focusTag: s.focusTag
      });
    };

    pushState(usePomodoroStore.getState());
    const unsubStore = usePomodoroStore.subscribe((state, prev) => {
      if (
        state.timeLeft !== prev.timeLeft ||
        state.isRunning !== prev.isRunning ||
        state.targetEndTime !== prev.targetEndTime ||
        state.pomodoroMode !== prev.pomodoroMode ||
        state.focusTag !== prev.focusTag
      ) {
        pushState(state);
      }
    });

    const unsubControl = subscribeDesktopPomodoroControl((rawAction) => {
      const parsed = parsePomodoroControlAction(rawAction);
      if (!parsed) return;
      const pom = usePomodoroStore.getState();
      if (parsed.type === 'toggle') pom.toggleRunning();
      else if (parsed.type === 'reset') pom.resetTimer();
      else if (parsed.type === 'mode_foco') pom.switchMode('foco');
      else if (parsed.type === 'mode_pausa') pom.switchMode('pausa_curta');
      else if (parsed.type === 'mode_pausa_longa') pom.switchMode('pausa_longa');
      else if (parsed.type === 'set_duration') pom.setCustomDuration(parsed.seconds);
      else if (parsed.type === 'sync_tick') pom.tick();
      else if (parsed.type === 'request_sync') {
        pushState(pom);
        return;
      }
      pushState(usePomodoroStore.getState());
    });

    return () => {
      unsubStore();
      unsubControl();
    };
  }, [miniMode]);

  if (miniMode) {
    return (
      <AppErrorBoundary>
        <Toaster
          position="bottom-center"
          toastOptions={{
            style: {
              background: '#0f172a',
              color: '#f8fafc',
              border: '1px solid #334155',
              borderRadius: '12px',
              fontSize: '12px'
            }
          }}
        />
        <Suspense fallback={null}>
          <BastianMiniWidget />
        </Suspense>
      </AppErrorBoundary>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center relative overflow-hidden font-mono select-none">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#06b6d40a_1px,transparent_1px),linear-gradient(to_bottom,#06b6d40a_1px,transparent_1px)] bg-[size:4rem_4rem]"></div>

        <div className="relative z-10 flex flex-col items-center">
          <div className="relative flex items-center justify-center w-64 h-64 mb-8">
            <div className="absolute inset-0 border-[1px] border-cyan-500/20 border-t-cyan-400 rounded-full animate-[spin_4s_linear_infinite]"></div>
            <div className="absolute inset-2 border-[1px] border-cyan-500/10 border-b-cyan-500 rounded-full animate-[spin_6s_linear_reverse_infinite]"></div>
            <div className="absolute inset-8 border-[2px] border-dashed border-cyan-400/40 rounded-full animate-[spin_8s_linear_infinite]"></div>
            <div className="absolute inset-16 border-2 border-cyan-300/20 border-l-cyan-300 border-r-cyan-300 rounded-full animate-[spin_3s_linear_reverse_infinite]"></div>

            <div className="w-16 h-16 bg-cyan-500/10 rounded-full flex items-center justify-center shadow-[0_0_30px_rgba(6,182,212,0.3)] backdrop-blur-sm border border-cyan-400/30">
              <div className="w-4 h-4 bg-cyan-300 rounded-full animate-ping"></div>
              <div className="absolute w-2 h-2 bg-white rounded-full"></div>
            </div>
          </div>

          <div className="text-center flex flex-col items-center gap-3">
            <h1 className="text-cyan-400 text-2xl font-bold tracking-[0.4em] uppercase drop-shadow-[0_0_10px_rgba(6,182,212,0.8)]">
              SISTEMA ONLINE
            </h1>
            <p className="text-cyan-500/70 text-xs tracking-widest uppercase animate-pulse">
              Inicializando rede neural e protocolos...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <BrowserRouter>
      <SystemNavigationBridge />
      <Toaster
        position="top-right"
        containerStyle={{ top: 72 }}
        toastOptions={{
          style: {
            background: '#0f172a',
            color: '#f8fafc',
            border: '1px solid #334155',
            borderRadius: '14px',
            fontSize: '13px'
          }
        }}
      />

      <Navbar />

      {isOffline && (
        <div
          role="status"
          className="w-full bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-xs font-medium py-2 px-4 flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span>Sem conexão — exibindo interface offline. Seus dados sincronizam automaticamente ao reconectar.</span>
        </div>
      )}

      <main className="bg-slate-950 min-h-screen text-slate-100 pb-36 md:pb-24">
        <AppErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/financeiro" element={<Financeiro />} />
              <Route path="/agenda" element={<Agenda />} />
              <Route path="/treino" element={<Treino />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Suspense>
        </AppErrorBoundary>
      </main>

      {/* Camada visual dinâmica + memórias (carregadas sob demanda) + texto (Ctrl+K) e voz */}
      <AppErrorBoundary>
        {isStageOpen && (
          <Suspense fallback={null}>
            <BastianStage />
          </Suspense>
        )}
        {isMemoryModalOpen && (
          <Suspense fallback={null}>
            <MemoryModal />
          </Suspense>
        )}
        {isChatDrawerOpen && (
          <Suspense fallback={null}>
            <BastianChatDrawer />
          </Suspense>
        )}
        {isHudModeOpen && (
          <Suspense fallback={null}>
            <JarvisHudOverlay />
          </Suspense>
        )}
      </AppErrorBoundary>
      <CommandPalette />
      <BarraComandoIA />
      <FloatingPomodoro />
    </BrowserRouter>
  );
}

export default App;