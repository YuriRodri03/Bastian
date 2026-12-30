import React, { useState, useEffect, useRef } from 'react';
import {
  Target, Dumbbell, Command, User, LogOut, Wallet, LayoutDashboard,
  Bell, BellRing, BellOff, Search, Download, Brain, MessageSquareText
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { useFinanceStore } from '../store/useFinanceStore';
import { useAgendaStore } from '../store/useAgendaStore';
import { useInboxStore } from '../store/useInboxStore';
import { useKanbanStore } from '../store/useKanbanStore';
import { useFitnessStore } from '../store/useFitnessStore';
import { useMemoryStore } from '../store/useMemoryStore';
import { useUiStore } from '../store/useUiStore';
import { getLocalTodayISO } from '../store/storeHelpers';
import { buildFullBackupJSON, downloadFile } from '../utils/exportData';
import { toast } from 'react-hot-toast';
import { registrarPushNoCelular } from '../services/pushService';

export default function Navbar() {
  const location = useLocation();
  const { user, signOut } = useAuthStore();
  const memoriesCount = useMemoryStore((s) => s.memories.length);
  const openMemoryModal = useUiStore((s) => s.openMemoryModal);
  const openChatDrawer = useUiStore((s) => s.openChatDrawer);

  const [pushStatus, setPushStatus] = useState('default');
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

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

  return (
    <nav className="sticky top-0 z-50 w-full bg-slate-950/80 backdrop-blur-md border-b border-slate-800">
      {/* Margem reduzida no mobile: px-2 */}
      <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16">

          {/* 1. LOGO E MARCA */}
          <Link to="/" className="flex items-center gap-1.5 sm:gap-2 cursor-pointer transition-opacity hover:opacity-80">
            <div className="bg-indigo-500/20 p-1.5 sm:p-2 rounded-lg border border-indigo-500/30">
              <Command className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />
            </div>
            {/* Texto escondido até telas médias (md) para poupar espaço */}
            <span className="font-bold text-white text-lg tracking-tight hidden md:block">
              Centro de Comando
            </span>
          </Link>

          {/* 2. NAVEGAÇÃO CENTRAL (Bastian removido, foco direto nos módulos) */}
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-700/50 shadow-inner">

            <Link
              to="/dashboard"
              className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-300 ${
                location.pathname === '/dashboard' || location.pathname === '/'
                  ? 'bg-slate-800 text-cyan-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Dashboard</span>
            </Link>

            <Link
              to="/financeiro"
              className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-300 ${
                location.pathname === '/financeiro'
                  ? 'bg-slate-800 text-emerald-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Wallet className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Financeiro</span>
            </Link>

            <Link
              to="/agenda"
              className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-300 ${
                location.pathname === '/agenda'
                  ? 'bg-slate-800 text-indigo-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Target className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Agenda</span>
            </Link>

            <Link
              to="/treino"
              className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-300 ${
                location.pathname === '/treino' || location.pathname === '/academia'
                  ? 'bg-slate-800 text-cyan-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Dumbbell className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Treino</span>
            </Link>

          </div>

          {/* 3. MENU DO USUÁRIO */}
          <div className="flex items-center gap-1 sm:gap-2.5">

            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('bastian:open-command-palette'))}
              title="Comando rápido por texto (Ctrl+K)"
              aria-label="Abrir comando rápido (Ctrl+K)"
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/70 text-slate-400 hover:text-cyan-300 transition-colors"
            >
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden lg:inline text-[11px] font-mono text-slate-500">Ctrl K</span>
            </button>

            <button
              type="button"
              onClick={() => openChatDrawer()}
              title="Chat Silencioso com Bastian IA (Ctrl+Shift+B)"
              aria-label="Abrir chat silencioso com Bastian IA"
              className="flex items-center justify-center p-1.5 sm:p-2 rounded-lg text-cyan-300/85 hover:text-cyan-200 hover:bg-cyan-950/50 border border-transparent hover:border-cyan-800/50 transition-colors"
            >
              <MessageSquareText className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            <button
              type="button"
              onClick={openMemoryModal}
              title={`Memórias do Bastian (${memoriesCount})`}
              aria-label={`Abrir memórias do Bastian (${memoriesCount})`}
              className="relative flex items-center justify-center p-1.5 sm:p-2 rounded-lg text-cyan-400/80 hover:text-cyan-300 hover:bg-cyan-950/50 border border-transparent hover:border-cyan-800/50 transition-colors"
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
              className={`flex items-center justify-center p-1.5 sm:p-2 rounded-lg transition-all duration-300 border ${
                pushStatus === 'granted'
                  ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20'
                  : pushStatus === 'denied'
                  ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
                  : 'text-cyan-400/70 hover:text-cyan-400 hover:bg-cyan-950/50 border-transparent hover:border-cyan-800/50'
              }`}
            >
              {pushStatus === 'granted' ? (
                <BellRing className="w-4 h-4 sm:w-5 sm:h-5" />
              ) : pushStatus === 'denied' ? (
                <BellOff className="w-4 h-4 sm:w-5 sm:h-5" />
              ) : (
                <Bell className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse" />
              )}
            </button>

            <div ref={profileRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setProfileOpen((open) => !open)}
                title={user?.email || 'Conta'}
                aria-label="Menu da conta"
                aria-expanded={profileOpen}
                className="flex items-center gap-2 text-slate-400 hover:text-slate-200 transition-colors p-1.5 sm:p-2 rounded-lg hover:bg-slate-800"
              >
                <User className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl p-3 space-y-2 z-50">
                  <div className="px-2 py-1 border-b border-slate-800">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Conta conectada</p>
                    <p className="text-xs text-slate-200 truncate mt-0.5">{user?.email || 'Usuário'}</p>
                  </div>
                  <div className="px-2 py-1 flex items-center justify-between text-xs text-slate-400">
                    <span>Notificações Push</span>
                    <span className={pushStatus === 'granted' ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                      {pushStatus === 'granted' ? 'Ativas' : pushStatus === 'denied' ? 'Bloqueadas' : 'Inativas'}
                    </span>
                  </div>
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
                        fichasTreino: useFitnessStore.getState().fichasTreino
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
              )}
            </div>

            <div className="h-5 sm:h-6 w-px bg-slate-800 mx-0.5 sm:mx-0"></div>

            <button
              type="button"
              onClick={() => signOut && signOut()}
              title="Sair da conta"
              aria-label="Sair da conta"
              className="flex items-center justify-center p-1.5 sm:p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

        </div>
      </div>
    </nav>
  );
}