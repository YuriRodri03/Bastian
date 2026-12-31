// src/components/CommandPalette.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Search,
  Command,
  LayoutDashboard,
  Wallet,
  Target,
  Dumbbell,
  Timer,
  Download,
  Database,
  Sparkles,
  Loader2,
  X,
  CornerDownLeft,
  Brain,
  Eye,
  EyeOff,
  Radar,
  MessageSquareText,
  CalendarRange
} from 'lucide-react';

import { parseTextCommand } from '../services/bastian/textCommands';
import { executarFerramenta, hidratarStoresSeNecessario } from '../services/bastian/executiveTools';
import { norm } from '../services/bastian/helpers';
import { useFinanceStore } from '../store/useFinanceStore';
import { useAgendaStore } from '../store/useAgendaStore';
import { useInboxStore } from '../store/useInboxStore';
import { useKanbanStore } from '../store/useKanbanStore';
import { useFitnessStore } from '../store/useFitnessStore';
import { usePomodoroStore } from '../store/usePomodoroStore';
import { useMemoryStore } from '../store/useMemoryStore';
import { useUiStore } from '../store/useUiStore';
import { getLocalTodayISO } from '../store/storeHelpers';
import {
  transactionsToCSV,
  healthLogsToCSV,
  buildFullBackupJSON,
  downloadFile
} from '../utils/exportData';
import { agendaItemsToICS } from '../services/googleCalendarService';
import { searchAcrossBastian } from '../utils/globalSearch';

const EXEMPLOS = [
  'briefing',
  'revisão da semana',
  'despesa 45,90 almoço',
  'tarefa revisar artigo',
  'agenda 15:00 reunião orientador',
  'foco 50',
  'memorizar meta de reserva R$ 15 mil',
  'buscar cotação do dólar'
];

export default function CommandPalette() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [resultFeedback, setResultFeedback] = useState(null);
  const inputRef = useRef(null);

  const isPomodoroRunning = usePomodoroStore((s) => s.isRunning);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const transactions = useFinanceStore((s) => s.transactions);
  const agendaItems = useAgendaStore((s) => s.agendaItems);
  const inboxTasks = useInboxStore((s) => s.inboxTasks);
  const kanbanTasks = useKanbanStore((s) => s.tasks);
  const fichasTreino = useFitnessStore((s) => s.fichasTreino);
  const memories = useMemoryStore((s) => s.memories);

  // Atalho global Ctrl+K / Cmd+K e evento customizado da Navbar
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const onOpenEvent = () => setIsOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('bastian:open-command-palette', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('bastian:open-command-palette', onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setResultFeedback(null);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const parsedCommand = useMemo(() => parseTextCommand(query), [query]);

  const globalResults = useMemo(
    () =>
      isOpen
        ? searchAcrossBastian(query, {
            transactions,
            agendaItems,
            inboxTasks,
            kanbanTasks,
            fichasTreino,
            memories,
            hideValues: privacyMode,
            limit: 6
          })
        : [],
    [isOpen, query, transactions, agendaItems, inboxTasks, kanbanTasks, fichasTreino, memories, privacyMode]
  );

  const quickActions = useMemo(() => {
    const today = getLocalTodayISO();
    const list = [
      {
        id: 'action-briefing',
        group: 'Bastian',
        label: 'Briefing Executivo do Dia',
        keywords: 'briefing dia resumo clima mercado insights radar atualizar bom dia',
        icon: Radar,
        run: async () => {
          setIsOpen(false);
          await hidratarStoresSeNecessario();
          await executarFerramenta(
            'gerar_briefing_dia',
            { incluir_web: true },
            { exibirMensagem: (msg) => toast(msg, { icon: '📡' }) }
          );
        }
      },
      {
        id: 'action-weekly-review',
        group: 'Bastian',
        label: 'Revisão Semanal Executiva (7 dias)',
        keywords: 'revisao semanal semana resumo relatorio 7 dias comparativo',
        icon: CalendarRange,
        run: async () => {
          setIsOpen(false);
          await hidratarStoresSeNecessario();
          await executarFerramenta(
            'gerar_revisao_semanal',
            {},
            { exibirMensagem: (msg) => toast(msg, { icon: '📊' }) }
          );
        }
      },
      {
        id: 'action-chat',
        group: 'Bastian',
        label: 'Abrir Chat Silencioso (Bastian IA)',
        keywords: 'chat conversar perguntar texto silencioso ia jarvis bastian',
        icon: MessageSquareText,
        run: () => {
          setIsOpen(false);
          useUiStore.getState().openChatDrawer();
        }
      },
      {
        id: 'nav-dashboard',
        group: 'Navegação',
        label: 'Ir para Dashboard',
        keywords: 'dashboard inicio home visao geral',
        icon: LayoutDashboard,
        run: () => {
          navigate('/dashboard');
          setIsOpen(false);
        }
      },
      {
        id: 'nav-financeiro',
        group: 'Navegação',
        label: 'Ir para Financeiro',
        keywords: 'financeiro financas dinheiro extrato investimentos',
        icon: Wallet,
        run: () => {
          navigate('/financeiro');
          setIsOpen(false);
        }
      },
      {
        id: 'nav-agenda',
        group: 'Navegação',
        label: 'Ir para Agenda & Kanban',
        keywords: 'agenda calendario compromissos inbox kanban tarefas',
        icon: Target,
        run: () => {
          navigate('/agenda');
          setIsOpen(false);
        }
      },
      {
        id: 'nav-treino',
        group: 'Navegação',
        label: 'Ir para Treino & Saúde',
        keywords: 'treino academia saude peso sono humor fichas',
        icon: Dumbbell,
        run: () => {
          navigate('/treino');
          setIsOpen(false);
        }
      },
      {
        id: 'action-pomodoro',
        group: 'Ações Rápidas',
        label: isPomodoroRunning ? 'Pausar Pomodoro' : 'Iniciar Pomodoro',
        keywords: 'pomodoro foco timer cronometro pausar iniciar',
        icon: Timer,
        run: () => {
          usePomodoroStore.getState().toggleRunning();
          toast.success(isPomodoroRunning ? 'Pomodoro pausado.' : 'Pomodoro iniciado!');
          setIsOpen(false);
        }
      },
      {
        id: 'action-memories',
        group: 'Ações Rápidas',
        label: 'Abrir Memórias do Bastian',
        keywords: 'memorias memoria lembrar preferencias metas jarvis cerebro',
        icon: Brain,
        run: () => {
          useUiStore.getState().openMemoryModal();
          setIsOpen(false);
        }
      },
      {
        id: 'action-privacy',
        group: 'Ações Rápidas',
        label: privacyMode ? 'Desativar Modo Privacidade (Mostrar Valores)' : 'Ativar Modo Privacidade (Ocultar Valores)',
        keywords: 'privacidade ocultar esconder mostrar valores financas sigilo',
        icon: privacyMode ? Eye : EyeOff,
        run: () => {
          useUiStore.getState().togglePrivacyMode();
          const ativo = useUiStore.getState().privacyMode;
          toast.success(ativo ? 'Modo privacidade ativado.' : 'Valores visíveis novamente.');
          setIsOpen(false);
        }
      },
      {
        id: 'export-finance-csv',
        group: 'Exportação & Backup',
        label: 'Exportar Finanças (CSV)',
        keywords: 'exportar csv excel financas transacoes planilha',
        icon: Download,
        run: () => {
          const { transactions } = useFinanceStore.getState();
          downloadFile(transactionsToCSV(transactions), `bastian-financas-${today}.csv`, 'text/csv;charset=utf-8');
          toast.success(`CSV financeiro exportado (${transactions.length} lançamentos).`);
          setIsOpen(false);
        }
      },
      {
        id: 'export-health-csv',
        group: 'Exportação & Backup',
        label: 'Exportar Saúde & Treinos (CSV)',
        keywords: 'exportar csv excel treino saude peso sono humor',
        icon: Download,
        run: () => {
          const { healthLogs } = useFitnessStore.getState();
          downloadFile(healthLogsToCSV(healthLogs), `bastian-saude-${today}.csv`, 'text/csv;charset=utf-8');
          toast.success(`CSV de saúde exportado (${healthLogs.length} registros).`);
          setIsOpen(false);
        }
      },
      {
        id: 'export-agenda-ics',
        group: 'Exportação & Backup',
        label: 'Exportar Agenda para Google Calendar (.ics)',
        keywords: 'exportar ics google calendar calendario agenda compromissos sincronizar',
        icon: Download,
        run: () => {
          const { agendaItems } = useAgendaStore.getState();
          downloadFile(agendaItemsToICS(agendaItems), `bastian-agenda-${today}.ics`, 'text/calendar;charset=utf-8');
          toast.success(`Agenda .ics exportada (${agendaItems.length} compromissos).`);
          setIsOpen(false);
        }
      },
      {
        id: 'export-backup-json',
        group: 'Exportação & Backup',
        label: 'Baixar Backup Completo (JSON)',
        keywords: 'backup json exportar tudo dados completo',
        icon: Database,
        run: () => {
          const json = buildFullBackupJSON({
            transactions: useFinanceStore.getState().transactions,
            agendaItems: useAgendaStore.getState().agendaItems,
            inboxTasks: useInboxStore.getState().inboxTasks,
            kanbanTasks: useKanbanStore.getState().tasks,
            healthLogs: useFitnessStore.getState().healthLogs,
            fichasTreino: useFitnessStore.getState().fichasTreino
          });
          downloadFile(json, `bastian-backup-${today}.json`, 'application/json;charset=utf-8');
          toast.success('Backup completo baixado em JSON!');
          setIsOpen(false);
        }
      }
    ];

    const q = norm(query);
    if (!q) return list;
    return list.filter((item) => norm(item.label).includes(q) || norm(item.keywords).includes(q));
  }, [navigate, query, isPomodoroRunning, privacyMode]);

  const executarComandoTexto = async (cmd) => {
    if (!cmd || isRunning) return;
    setIsRunning(true);
    setResultFeedback(null);

    try {
      await hidratarStoresSeNecessario();
      let ultimoAviso = '';
      const resposta = await executarFerramenta(cmd.toolName, cmd.args, {
        exibirMensagem: (msg) => {
          ultimoAviso = msg;
        }
      });

      if (resposta?.status === 'erro') {
        throw new Error(resposta.mensagem || 'Não foi possível concluir o comando.');
      }

      if (cmd.toolName === 'pesquisar_internet') {
        setResultFeedback({
          type: 'info',
          title: cmd.label,
          body: resposta?.resultado_atualizado || resposta?.mensagem || 'Pesquisa concluída no painel do Bastian.',
          sources: resposta?.fontes_consultadas || []
        });
      } else if (cmd.toolName === 'consultar_dados') {
        const saldo = resposta?.saldo_atual_em_conta ?? useFinanceStore.getState().balance;
        const investido = resposta?.total_investido_na_carteira ?? useFinanceStore.getState().investedBalance;
        setResultFeedback({
          type: 'success',
          title: 'Resumo Financeiro',
          body: `Saldo em conta: R$ ${Number(saldo).toFixed(2)} • Carteira investida: R$ ${Number(investido).toFixed(2)}`
        });
      } else {
        toast.success(ultimoAviso || cmd.label);
        setIsOpen(false);
      }
    } catch (err) {
      setResultFeedback({
        type: 'error',
        title: 'Erro ao executar comando',
        body: err?.message || 'Falha inesperada ao processar o comando.'
      });
    } finally {
      setIsRunning(false);
    }
  };

  const openGlobalResult = (item) => {
    setIsOpen(false);
    if (item.action === 'open_memories') {
      useUiStore.getState().openMemoryModal();
    } else if (item.route) {
      navigate(item.route);
    }
  };

  // Lista combinada: comando interpretado no topo (se houver) + resultados globais + ações filtradas
  const totalItems = (parsedCommand ? 1 : 0) + globalResults.length + quickActions.length;

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (totalItems > 0) setSelectedIndex((i) => (i + 1) % totalItems);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (totalItems > 0) setSelectedIndex((i) => (i - 1 + totalItems) % totalItems);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const offsetAfterCmd = parsedCommand ? 1 : 0;
      if (parsedCommand && selectedIndex === 0) {
        executarComandoTexto(parsedCommand);
        return;
      }
      const globalIdx = selectedIndex - offsetAfterCmd;
      if (globalIdx >= 0 && globalIdx < globalResults.length) {
        openGlobalResult(globalResults[globalIdx]);
        return;
      }
      const actionIdx = globalIdx - globalResults.length;
      const action = quickActions[actionIdx];
      if (action) {
        action.run();
      } else if (query.trim()) {
        // Fallback inteligente: envia linguagem natural para o cérebro IA silencioso do Bastian
        const prompt = query.trim();
        setIsOpen(false);
        useUiStore.getState().openChatDrawer(prompt);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[10vh] px-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setIsOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Comando Rápido do Bastian"
        className="w-full max-w-xl bg-slate-900/95 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Campo de busca / comando */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (parsedCommand) {
              executarComandoTexto(parsedCommand);
            } else if (globalResults[0]) {
              openGlobalResult(globalResults[0]);
            } else if (quickActions[0]) {
              quickActions[0].run();
            } else if (query.trim()) {
              const prompt = query.trim();
              setIsOpen(false);
              useUiStore.getState().openChatDrawer(prompt);
            }
          }}
          className="flex items-center gap-2.5 px-4 py-3.5 border-b border-slate-800"
        >
          {isRunning ? (
            <Loader2 className="w-5 h-5 text-cyan-400 animate-spin shrink-0" />
          ) : (
            <Search className="w-5 h-5 text-cyan-400 shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            enterKeyHint="send"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isRunning}
            placeholder='Busque dados, digite um comando ou pergunte ao Bastian...'
            className="w-full bg-transparent text-sm sm:text-base text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          {query.trim() && (
            <button
              type="submit"
              disabled={isRunning}
              className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-semibold shrink-0 disabled:opacity-50 transition-colors"
            >
              Enviar
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Fechar"
            className="p-1 text-slate-500 hover:text-slate-200 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        {/* Resultado inline (pesquisa / resumo / erro) */}
        {resultFeedback && (
          <div
            className={`mx-3 mt-3 p-3.5 rounded-xl border text-xs leading-relaxed space-y-1.5 ${
              resultFeedback.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                : 'bg-cyan-500/10 border-cyan-500/30 text-slate-200'
            }`}
          >
            <div className="font-bold text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{resultFeedback.title}</span>
            </div>
            <p className="text-slate-200">{resultFeedback.body}</p>
            {resultFeedback.sources?.length > 0 && (
              <p className="text-[11px] text-slate-400">Fontes: {resultFeedback.sources.join(' · ')}</p>
            )}
          </div>
        )}

        {/* Lista de sugestões, resultados globais e ações */}
        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {parsedCommand && (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => executarComandoTexto(parsedCommand)}
              onMouseEnter={() => setSelectedIndex(0)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl text-left transition-colors ${
                selectedIndex === 0
                  ? 'bg-cyan-500/15 border border-cyan-500/40 text-cyan-200'
                  : 'border border-transparent text-slate-200 hover:bg-slate-800/70'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-300 shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{parsedCommand.label}</p>
                  <p className="text-[11px] text-slate-400">Comando direto do Bastian</p>
                </div>
              </div>
              <span className="flex items-center gap-1 text-[11px] text-cyan-400 font-mono shrink-0">
                Enter <CornerDownLeft className="w-3 h-3" />
              </span>
            </button>
          )}

          {globalResults.length > 0 && (
            <div className="pt-1 pb-1 space-y-1">
              <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Resultados no Sistema
              </div>
              {globalResults.map((item, idx) => {
                const listIdx = (parsedCommand ? 1 : 0) + idx;
                const active = selectedIndex === listIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openGlobalResult(item)}
                    onMouseEnter={() => setSelectedIndex(listIdx)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                      active ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-400 truncate">{item.subtitle}</p>
                    </div>
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 shrink-0">
                      {item.module}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {quickActions.map((action, idx) => {
            const Icon = action.icon;
            const globalIdx = (parsedCommand ? 1 : 0) + globalResults.length + idx;
            const active = selectedIndex === globalIdx;
            return (
              <button
                key={action.id}
                type="button"
                onClick={action.run}
                onMouseEnter={() => setSelectedIndex(globalIdx)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                  active ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
                  <span className="text-sm font-medium">{action.label}</span>
                </div>
                <span className="text-[10px] uppercase tracking-wider text-slate-500">{action.group}</span>
              </button>
            );
          })}

          {!parsedCommand && globalResults.length === 0 && quickActions.length === 0 && query.trim() && (
            <button
              type="button"
              onClick={() => {
                const prompt = query.trim();
                setIsOpen(false);
                useUiStore.getState().openChatDrawer(prompt);
              }}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-left hover:bg-cyan-500/15 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MessageSquareText className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="text-sm truncate">Perguntar ao Bastian IA: &ldquo;{query.trim()}&rdquo;</span>
              </div>
              <span className="text-[11px] font-mono text-cyan-400 shrink-0">Enter</span>
            </button>
          )}
        </div>

        {/* Rodapé com exemplos clicáveis */}
        <div className="px-3.5 py-2.5 border-t border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-1">
              <Command className="w-3 h-3" /> Exemplos:
            </span>
            {EXEMPLOS.slice(0, 4).map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setQuery(ex)}
                className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition-colors"
              >
                {ex}
              </button>
            ))}
          </div>
          <span className="text-[10px] text-slate-500 font-mono hidden sm:inline">↑↓ navegar · Esc fechar</span>
        </div>
      </div>
    </div>
  );
}
