// src/App.jsx
import React, { Component, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { supabase } from './lib/supabase';
import { Toaster } from 'react-hot-toast';

// IMPORTS DOS STORES ZUSTAND
import { useAuthStore } from './store/useAuthStore';
import { useAgendaStore } from './store/useAgendaStore';
import { useFinanceStore } from './store/useFinanceStore';
import { useInboxStore } from './store/useInboxStore';
import { useKanbanStore } from './store/useKanbanStore';
import { useFitnessStore } from './store/useFitnessStore';
import { useChatStore } from './store/useChatStore';

// IMPORT DO SERVIÇO DE PUSH NOTIFICATION
import { sincronizarPushSeJaPermitido } from './services/pushService';

// IMPORTS DAS PÁGINAS E COMPONENTES
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Financeiro from './pages/Financeiro';
import Agenda from './pages/Agenda';
import Treino from './pages/Treino';
import Navbar from './components/Navbar';
import BarraComandoIA from './components/BarraComandoIA';
import BastianStage from './components/BastianStage';
import FloatingPomodoro from './components/FloatingPomodoro';

// =====================================================================
// 1. REGISTRO DO SERVICE WORKER (Bastian Notifier)
// =====================================================================
if ('serviceWorker' in navigator && 'PushManager' in window) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        console.log('Bastian Notifier (Service Worker) online. Escopo:', registration.scope);
      })
      .catch((error) => {
        console.error('Falha nos sistemas de notificação:', error);
      });
  });
}

// =====================================================================
// 2. FUNÇÃO GLOBAL DE DISPARO NATIVO (Apenas para boas-vindas)
// =====================================================================
export const dispararNotificacaoBastian = (titulo, mensagem) => {
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker.ready
      .then((registration) => {
        registration.showNotification(titulo, {
          body: mensagem,
          icon: '/icon-192x192.png',
          badge: '/icon-192x192.png',
          vibrate: [200, 100, 200, 100, 200],
          requireInteraction: true
        });
      })
      .catch(() => {
        new Notification(titulo, { body: mensagem });
      });
  }
};

// =====================================================================
// 3. ERROR BOUNDARY (Impede que um erro isolado derrube o app inteiro)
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
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md bg-slate-900/90 border border-rose-500/30 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h2 className="text-lg font-bold text-rose-300">Ops, algo quebrou nesta tela</h2>
            <p className="text-xs text-slate-400 font-mono break-words">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-xs font-bold transition-all"
            >
              Tentar recarregar a aba
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function App() {
  const { user, initialize, isLoading } = useAuthStore();

  const fetchAgendaItems = useAgendaStore((state) => state.fetchAgendaItems);
  const fetchTransactions = useFinanceStore((state) => state.fetchTransactions);
  const fetchInboxTasks = useInboxStore((state) => state.fetchInboxTasks);
  const fetchKanbanTasks = useKanbanStore((state) => state.fetchKanbanTasks);
  const fetchHealthLogs = useFitnessStore((state) => state.fetchHealthLogs);
  const fetchMemoria = useChatStore((state) => state.fetchMemoria);

  const [showLoading, setShowLoading] = useState(true);

  // MOTOR 1: INICIALIZAÇÃO DE AUTENTICAÇÃO
  useEffect(() => {
    initialize();
  }, [initialize]);

  // MOTOR 2: CARREGAMENTO GLOBAL DE DADOS E SINCRONIZAÇÃO SILENCIOSA DE PUSH
  useEffect(() => {
    if (!user) return;

    fetchAgendaItems?.();
    fetchTransactions?.();
    fetchInboxTasks?.();
    fetchKanbanTasks?.();
    fetchHealthLogs?.();
    fetchMemoria?.();

    // Renova a inscrição push sem disparar popup automático bloqueado pelo navegador
    sincronizarPushSeJaPermitido();
  }, [user, fetchAgendaItems, fetchTransactions, fetchInboxTasks, fetchKanbanTasks, fetchHealthLogs, fetchMemoria]);

  // Vigia de Autenticação do Supabase
  useEffect(() => {
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        useAuthStore.setState({ user: null });
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        useAuthStore.setState({ user: session.user });
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Controle de tempo mínimo da animação cibernética
  useEffect(() => {
    if (isLoading) {
      setShowLoading(true);
    } else {
      const timer = setTimeout(() => {
        setShowLoading(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [isLoading]);

  if (showLoading) {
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
            <div className="flex gap-2 justify-center mt-4 opacity-70">
              <div className="w-12 h-1 bg-cyan-500/60 animate-pulse"></div>
              <div className="w-4 h-1 bg-cyan-500/60 animate-pulse delay-75"></div>
              <div className="w-8 h-1 bg-cyan-500/60 animate-pulse delay-150"></div>
              <div className="w-20 h-1 bg-cyan-500/60 animate-pulse delay-300"></div>
            </div>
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
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            background: '#1e293b',
            color: '#f8fafc',
            border: '1px solid #334155'
          }
        }}
      />

      <Navbar />

      <main className="bg-slate-950 min-h-screen text-slate-100 pb-24">
        <AppErrorBoundary>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/financeiro" element={<Financeiro />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/treino" element={<Treino />} />
          </Routes>
        </AppErrorBoundary>
      </main>

      {/* Camada visual dinâmica + mente onipresente do Bastian */}
      <BastianStage />
      <BarraComandoIA />
      <FloatingPomodoro />
    </BrowserRouter>
  );
}

export default App;