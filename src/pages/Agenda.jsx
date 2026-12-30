// src/pages/Agenda.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAgendaStore } from '../store/useAgendaStore';
import { useFinanceStore } from '../store/useFinanceStore';
import { useKanbanStore } from '../store/useKanbanStore';
import { useInboxStore } from '../store/useInboxStore';
import { normalizeDateISO } from '../utils/financeUtils';
import AgendaTimeGrid from '../components/AgendaTimeGrid';
import AgendaSidebar from '../components/AgendaSidebar';
import {
  EVENT_CATEGORIES,
  ERRO_PADRAO,
  getCategoryStyle,
  sortEventsByTime,
  norm,
  porData,
  tituloTransacao,
  somarUmaHora,
  resumirTransacoes,
  gerarDatasRecorrentes
} from '../components/agenda/agendaHelpers';
import { TabButton, DeleteButton } from '../components/agenda/AgendaPrimitives';
import AgendaKanbanBoard from '../components/agenda/AgendaKanbanBoard';
import AgendaDayModal from '../components/agenda/AgendaDayModal';
import AgendaEventModal from '../components/agenda/AgendaEventModal';
import GoogleCalendarBar from '../components/agenda/GoogleCalendarBar';
import {
  Calendar as CalendarIcon, CheckSquare, Target, Plus,
  ChevronLeft, ChevronRight, X, Eye,
  Edit2, ListTodo, Layers, Search,
  Check, AlertCircle, Wallet
} from 'lucide-react';
import {
  format, addMonths, subMonths, addWeeks, subWeeks, addDays, subDays,
  startOfMonth, endOfMonth, startOfWeek, endOfWeek, isSameMonth,
  isSameDay, parseISO
} from 'date-fns';
import { ptBR } from 'date-fns/locale';

export default function Agenda() {
  const {
    agendaItems, addAgendaItem, updateAgendaItem, deleteAgendaItem, toggleItemCompletion,
    fetchAgendaItems, error: agendaError
  } = useAgendaStore();
  const { transactions, fetchTransactions, toggleTransactionStatus, error: financeError } = useFinanceStore();
  const {
    tasks: kanbanTasks, addTask: addKanbanTask, updateTask: updateKanbanTask, moveTask,
    fetchKanbanTasks, deleteTask: deleteKanbanTask, error: kanbanError
  } = useKanbanStore();
  const {
    inboxTasks, addInboxTask, updateInboxTask, toggleInboxTask, deleteInboxTask,
    fetchInboxTasks, error: inboxError
  } = useInboxStore();

  const [currentDate, setCurrentDate] = useState(new Date());
  const [activeTab, setActiveTab] = useState('calendar');
  const [calendarMode, setCalendarMode] = useState('month');
  const [searchQuery, setSearchQuery] = useState('');

  // FILTROS DE CAMADAS E CATEGORIAS (SIDEBAR)
  const [visibleCategories, setVisibleCategories] = useState({});
  const [showFinanceLayer, setShowFinanceLayer] = useState(true);
  const [showInboxLayer, setShowInboxLayer] = useState(true);

  const toggleCategory = (key) =>
    setVisibleCategories((prev) => ({ ...prev, [key]: prev[key] === false }));

  // INBOX
  const [newInboxTitle, setNewInboxTitle] = useState('');
  const [editingInboxId, setEditingInboxId] = useState(null);
  const [editInboxTitle, setEditInboxTitle] = useState('');
  const [editInboxDate, setEditInboxDate] = useState('');

  // KANBAN
  const [addingKanbanCol, setAddingKanbanCol] = useState(null);
  const [newKanbanTitle, setNewKanbanTitle] = useState('');
  const [editingKanbanId, setEditingKanbanId] = useState(null);
  const [editKanbanTitle, setEditKanbanTitle] = useState('');
  const [dragOverCol, setDragOverCol] = useState(null);

  // EXCLUSÃO EM 2 TOQUES E ERROS DE AÇÕES
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const confirmTimerRef = useRef(null);
  const [actionError, setActionError] = useState('');

  // MODAL DE EVENTO
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [newItem, setNewItem] = useState({
    title: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    time: '',
    end_time: '',
    category: 'evento'
  });

  // RECORRÊNCIA
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceType, setRecurrenceType] = useState('weekly');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');

  // MODAL DE DETALHES DO DIA (focus: 'all' | 'finance')
  const [selectedDayModal, setSelectedDayModal] = useState({
    isOpen: false,
    date: null,
    focus: 'all'
  });

  const abrirDia = (dia, focus = 'all') =>
    setSelectedDayModal({ isOpen: true, date: dia, focus });

  const fecharDiaModal = () =>
    setSelectedDayModal({ isOpen: false, date: null, focus: 'all' });

  useEffect(() => {
    fetchAgendaItems();
    fetchTransactions();
    fetchKanbanTasks();
    fetchInboxTasks();
  }, [fetchAgendaItems, fetchTransactions, fetchKanbanTasks, fetchInboxTasks]);

  useEffect(() => () => clearTimeout(confirmTimerRef.current), []);

  /* ------------------------ Erros e ações seguras ------------------------ */

  const runAction = async (fn, mensagem = ERRO_PADRAO) => {
    try {
      setActionError('');
      await fn();
      return true;
    } catch (erro) {
      console.error(erro);
      setActionError(mensagem);
      return false;
    }
  };

  const erroDosStores = agendaError || inboxError || kanbanError || financeError;
  const erroVisivel = actionError || erroDosStores;

  const limparErros = () => {
    setActionError('');
    useAgendaStore.setState({ error: null });
    useInboxStore.setState({ error: null });
    useKanbanStore.setState({ error: null });
    useFinanceStore.setState({ error: null });
  };

  const triggerSafeDelete = (uniqueKey, callback) => {
    clearTimeout(confirmTimerRef.current);
    if (confirmDeleteId === uniqueKey) {
      setConfirmDeleteId(null);
      runAction(callback, 'Não foi possível excluir. Tente novamente.');
      return;
    }
    setConfirmDeleteId(uniqueKey);
    confirmTimerRef.current = setTimeout(() => setConfirmDeleteId(null), 3000);
  };

  /* --------------------- Navegação de datas e grade ---------------------- */

  const nextPeriod = () => {
    if (activeTab === 'inbox' || calendarMode === 'day') setCurrentDate(addDays(currentDate, 1));
    else if (calendarMode === 'week') setCurrentDate(addWeeks(currentDate, 1));
    else setCurrentDate(addMonths(currentDate, 1));
  };

  const prevPeriod = () => {
    if (activeTab === 'inbox' || calendarMode === 'day') setCurrentDate(subDays(currentDate, 1));
    else if (calendarMode === 'week') setCurrentDate(subWeeks(currentDate, 1));
    else setCurrentDate(subMonths(currentDate, 1));
  };

  const goToToday = () => setCurrentDate(new Date());

  const calendarDays = useMemo(() => {
    let startDate;
    let endDate;
    if (calendarMode === 'month') {
      startDate = startOfWeek(startOfMonth(currentDate));
      endDate = endOfWeek(endOfMonth(currentDate));
    } else if (calendarMode === 'week') {
      startDate = startOfWeek(currentDate);
      endDate = endOfWeek(currentDate);
    } else {
      startDate = currentDate;
      endDate = currentDate;
    }

    const days = [];
    let day = startDate;
    while (day <= endDate) {
      days.push(day);
      day = addDays(day, 1);
    }
    return days;
  }, [currentDate, calendarMode]);

  const renderHeaderTitle = () => {
    if (calendarMode === 'month') return format(currentDate, 'MMMM yyyy', { locale: ptBR });
    if (calendarMode === 'week') {
      const weekStart = startOfWeek(currentDate);
      const weekEnd = endOfWeek(currentDate);
      if (isSameMonth(weekStart, weekEnd)) {
        return `${format(weekStart, 'd')} a ${format(weekEnd, 'd')} de ${format(weekStart, 'MMMM yyyy', { locale: ptBR })}`;
      }
      return `${format(weekStart, 'd')} de ${format(weekStart, 'MMM', { locale: ptBR })} a ${format(weekEnd, 'd')} de ${format(weekEnd, 'MMM yyyy', { locale: ptBR })}`;
    }
    return format(currentDate, "EEEE, d 'de' MMMM", { locale: ptBR });
  };

  /* ---------------------- Índices por dia (calendário) --------------------- */

  const query = useMemo(() => norm(searchQuery), [searchQuery]);

  const eventosPorDia = useMemo(() => porData(agendaItems, (i) => i.date), [agendaItems]);
  const tarefasPorDia = useMemo(() => porData(inboxTasks, (t) => t.date), [inboxTasks]);
  const transacoesPorDia = useMemo(
    () => porData(transactions, (t) => (t.date ? normalizeDateISO(t.date) : null)),
    [transactions]
  );

  const eventosDoDia = (dataISO) => {
    const lista = (eventosPorDia.get(dataISO) || []).filter(
      (e) => visibleCategories[e.category || 'evento'] !== false
    );
    const filtrada = query ? lista.filter((e) => norm(`${e.title} ${e.category || ''}`).includes(query)) : lista;
    return sortEventsByTime(filtrada);
  };

  const transacoesDoDia = (dataISO) => {
    if (!showFinanceLayer) return [];
    const lista = transacoesPorDia.get(dataISO) || [];
    return query ? lista.filter((t) => norm(tituloTransacao(t)).includes(query)) : lista;
  };

  const tarefasPendentesDoDia = (dataISO) => {
    if (!showInboxLayer) return [];
    return (tarefasPorDia.get(dataISO) || []).filter(
      (t) => !t.completed && (!query || norm(t.title).includes(query))
    );
  };

  /* ----------------------------- Inbox diário ------------------------------ */

  const hojeISO = format(new Date(), 'yyyy-MM-dd');
  const currentSelectedDateString = format(currentDate, 'yyyy-MM-dd');
  const visualizandoHoje = currentSelectedDateString === hojeISO;

  const tarefasDoDiaSelecionado = useMemo(() => {
    const lista = inboxTasks || [];
    const doDia = lista.filter((t) => !t.date || t.date === currentSelectedDateString);
    const atrasadas = visualizandoHoje
      ? lista.filter((t) => t.date && t.date < hojeISO && !t.completed).sort((a, b) => a.date.localeCompare(b.date))
      : [];
    return [...atrasadas, ...doDia].filter((t) => !query || norm(t.title).includes(query));
  }, [inboxTasks, currentSelectedDateString, visualizandoHoje, hojeISO, query]);

  const inboxProgress = useMemo(() => {
    if (tarefasDoDiaSelecionado.length === 0) return 0;
    const concluidas = tarefasDoDiaSelecionado.filter((t) => t.completed).length;
    return Math.round((concluidas / tarefasDoDiaSelecionado.length) * 100);
  }, [tarefasDoDiaSelecionado]);

  const handleAddInboxTaskWithDate = async (e) => {
    e.preventDefault();
    const titulo = newInboxTitle.trim();
    if (!titulo) return;
    const ok = await runAction(() => addInboxTask(titulo, currentSelectedDateString), 'Não foi possível adicionar a tarefa.');
    if (ok) setNewInboxTitle('');
  };

  const handleStartEditInbox = (task) => {
    setEditingInboxId(task.id);
    setEditInboxTitle(task.title || '');
    setEditInboxDate(task.date || currentSelectedDateString);
  };

  const handleSaveEditInbox = async (taskId, { mantemData = false } = {}) => {
    if (!editInboxTitle.trim()) return;
    const updates = { title: editInboxTitle.trim() };
    if (!mantemData) updates.date = editInboxDate || currentSelectedDateString;

    const ok = await runAction(() => updateInboxTask(taskId, updates), 'Não foi possível salvar a tarefa.');
    if (ok) setEditingInboxId(null);
  };

  /* ------------------------------- Kanban --------------------------------- */

  const handleAddKanbanSubmit = async (e, columnId) => {
    e.preventDefault();
    const titulo = newKanbanTitle.trim();
    if (!titulo) return;
    const ok = await runAction(() => addKanbanTask(titulo, columnId), 'Não foi possível adicionar o cartão.');
    if (ok) {
      setNewKanbanTitle('');
      setAddingKanbanCol(null);
    }
  };

  const handleStartEditKanban = (task) => {
    setEditingKanbanId(task.id);
    setEditKanbanTitle(task.title || '');
  };

  const handleSaveEditKanban = async (taskId) => {
    if (!editKanbanTitle.trim()) return;
    const ok = await runAction(
      () => updateKanbanTask(taskId, { title: editKanbanTitle.trim() }),
      'Não foi possível salvar o cartão.'
    );
    if (ok) setEditingKanbanId(null);
  };

  /* ------------------------ Modal de evento da agenda ----------------------- */

  const fecharModalFormulario = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setFormError('');
    setNewItem({ title: '', date: format(currentDate, 'yyyy-MM-dd'), time: '', end_time: '', category: 'evento' });
    setIsRecurring(false);
    setRecurrenceEndDate('');
    setRecurrenceType('weekly');
  };

  const abrirModalNovoEvento = (defaultDate = currentDate, defaultTime = '') => {
    setEditingId(null);
    setFormError('');
    setNewItem({
      title: '',
      date: format(defaultDate, 'yyyy-MM-dd'),
      time: defaultTime,
      end_time: defaultTime ? somarUmaHora(defaultTime) : '',
      category: 'evento'
    });
    setIsRecurring(false);
    setRecurrenceEndDate('');
    setIsModalOpen(true);
  };

  const handleEditClick = (evento) => {
    setEditingId(evento.id);
    setFormError('');
    setNewItem({
      title: evento.title,
      date: evento.date,
      time: evento.time ? evento.time.substring(0, 5) : '',
      end_time: evento.end_time ? evento.end_time.substring(0, 5) : '',
      category: evento.category || 'evento'
    });
    fecharDiaModal();
    setIsModalOpen(true);
  };

  const recorrencia = useMemo(() => {
    if (editingId || !isRecurring || !recurrenceEndDate || !newItem.date) return null;
    return gerarDatasRecorrentes(newItem.date, recurrenceEndDate, recurrenceType);
  }, [editingId, isRecurring, recurrenceEndDate, newItem.date, recurrenceType]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const titulo = newItem.title.trim();
    if (!titulo || !newItem.date) return;

    if (newItem.end_time && !newItem.time) {
      return setFormError('Informe o horário de início antes de definir o término.');
    }
    if (newItem.time && newItem.end_time && newItem.end_time <= newItem.time) {
      return setFormError('O horário de término precisa ser maior que o de início.');
    }

    const payloadBase = {
      ...newItem,
      title: titulo,
      time: newItem.time || null,
      end_time: newItem.end_time || null
    };

    let lote = null;
    if (!editingId && isRecurring) {
      if (!recurrenceEndDate) return setFormError('Informe até quando o compromisso deve se repetir.');
      if (!recorrencia || recorrencia.datas.length === 0) {
        return setFormError('A data final precisa ser igual ou posterior à data inicial.');
      }
      lote = recorrencia.datas.map((data) => ({ ...payloadBase, date: data }));
    }

    setIsSubmitting(true);
    setFormError('');
    try {
      if (editingId) await updateAgendaItem(editingId, payloadBase);
      else if (lote) await addAgendaItem(lote);
      else await addAgendaItem(payloadBase);

      fecharModalFormulario();
    } catch (erro) {
      console.error('Erro ao salvar o evento:', erro);
      setFormError('Não foi possível salvar o compromisso. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (!isModalOpen && !selectedDayModal.isOpen) return undefined;

    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (isModalOpen) fecharModalFormulario();
      else fecharDiaModal();
    };
    document.addEventListener('keydown', onKey);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflowAnterior;
    };
  }, [isModalOpen, selectedDayModal.isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------ Dados do modal do dia -------------------------- */

  const diaModalISO = selectedDayModal.date ? format(selectedDayModal.date, 'yyyy-MM-dd') : null;
  const eventosModal = diaModalISO ? sortEventsByTime(eventosPorDia.get(diaModalISO) || []) : [];
  const tarefasModal = diaModalISO ? tarefasPorDia.get(diaModalISO) || [] : [];
  const transacoesModal = useMemo(
    () => (diaModalISO ? transacoesPorDia.get(diaModalISO) || [] : []),
    [diaModalISO, transacoesPorDia]
  );
  const isFinanceOnly = selectedDayModal.focus === 'finance';
  const resumoCaixaModal = useMemo(() => resumirTransacoes(transacoesModal), [transacoesModal]);

  /* -------------------------------- Render -------------------------------- */

  return (
    <div className="min-h-[calc(100vh-80px)] w-full px-3 py-6 sm:p-8 font-sans flex flex-col items-center overflow-x-hidden box-border max-w-[100vw]">

      {/* CABEÇALHO */}
      <div className="w-full max-w-7xl mb-6 sm:mb-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-gradient-to-br from-cyan-500/20 to-blue-500/10 rounded-2xl border border-cyan-500/20 backdrop-blur-md shadow-lg shadow-cyan-500/10">
            <Target className="text-cyan-400 w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Centro de Produtividade</h1>
            <p className="text-xs sm:text-sm text-slate-400 font-medium">Agenda Integrada, Inbox Diário & Projetos</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              aria-label="Filtrar eventos ou tarefas"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar eventos ou tarefas..."
              className="w-full bg-black/40 border border-white/10 rounded-xl pl-9 pr-8 py-2 text-base sm:text-sm text-slate-200 focus:outline-none focus:border-cyan-500/50 placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar filtro"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center bg-black/40 border border-white/10 p-1.5 rounded-xl sm:rounded-2xl backdrop-blur-xl shadow-inner overflow-x-auto custom-scrollbar shrink-0 snap-x">
            <TabButton active={activeTab === 'calendar'} onClick={() => setActiveTab('calendar')} icon={<CalendarIcon size={16} />} label="Calendário" />
            <TabButton active={activeTab === 'inbox'} onClick={() => setActiveTab('inbox')} icon={<ListTodo size={16} />} label="Inbox Diário" />
            <TabButton active={activeTab === 'projects'} onClick={() => setActiveTab('projects')} icon={<Layers size={16} />} label="Kanban" />
          </div>
        </div>
      </div>

      {/* AVISO DE ERRO */}
      {erroVisivel && (
        <div
          role="alert"
          title={erroDosStores || undefined}
          className="w-full max-w-7xl mb-4 flex items-start justify-between gap-3 text-xs sm:text-sm font-semibold text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-3"
        >
          <span className="flex items-start gap-2">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            {actionError || 'Houve uma falha ao sincronizar alguns dados com o servidor.'}
          </span>
          <button type="button" onClick={limparErros} aria-label="Fechar aviso" className="shrink-0 hover:text-rose-200">
            <X size={16} />
          </button>
        </div>
      )}

      <main className="w-full max-w-7xl flex-1 flex flex-col relative">

        {/* BOTÃO FLUTUANTE (MOBILE) */}
        {activeTab === 'calendar' && (
          <button
            type="button"
            onClick={() => abrirModalNovoEvento(currentDate)}
            aria-label="Novo evento"
            className="sm:hidden fixed bottom-24 right-5 z-[90] w-14 h-14 bg-cyan-600 rounded-full shadow-[0_4px_20px_rgba(6,182,212,0.5)] flex items-center justify-center text-white hover:bg-cyan-500 active:scale-95 transition-all"
          >
            <Plus size={28} />
          </button>
        )}

        {/* ================= ABA 1: CALENDÁRIO (SIDEBAR + GRADE) ================= */}
        {activeTab === 'calendar' && (
          <>
            <GoogleCalendarBar agendaItems={agendaItems} addAgendaItem={addAgendaItem} />
            <div className="flex gap-5 items-start w-full">
            <AgendaSidebar
              currentDate={currentDate}
              onSelectDate={(d) => setCurrentDate(d)}
              onNewEvent={abrirModalNovoEvento}
              categories={EVENT_CATEGORIES}
              visibleCategories={visibleCategories}
              onToggleCategory={toggleCategory}
              showFinance={showFinanceLayer}
              onToggleFinance={() => setShowFinanceLayer((v) => !v)}
              showInbox={showInboxLayer}
              onToggleInbox={() => setShowInboxLayer((v) => !v)}
            />

            <div className="flex-1 min-w-0 flex flex-col">
              {/* BARRA DE NAVEGAÇÃO DO CALENDÁRIO */}
              <div className="w-full flex flex-col md:flex-row justify-between items-center gap-4 bg-black/20 p-4 sm:p-5 border border-white/10 rounded-t-2xl sm:rounded-t-3xl transition-all">
                <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-5 w-full md:w-auto">
                  <h2 className="text-lg sm:text-xl font-bold text-white capitalize text-center sm:text-left min-w-[200px] flex items-center justify-center sm:justify-start gap-2">
                    {renderHeaderTitle()}
                  </h2>

                  <div className="flex items-center justify-center gap-2 bg-white/5 p-1 rounded-xl border border-white/5 w-full sm:w-auto">
                    <button type="button" onClick={prevPeriod} aria-label="Período anterior" className="p-2 hover:bg-white/10 rounded-lg text-slate-300 transition-colors">
                      <ChevronLeft size={18} />
                    </button>
                    <button type="button" onClick={goToToday} className="px-4 py-1.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors">
                      Hoje
                    </button>
                    <button type="button" onClick={nextPeriod} aria-label="Próximo período" className="p-2 hover:bg-white/10 rounded-lg text-slate-300 transition-colors">
                      <ChevronRight size={18} />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto justify-between sm:justify-end">
                  <div className="flex bg-black/40 p-1 rounded-xl border border-white/10 w-full sm:w-auto">
                    {[
                      { id: 'month', label: 'Mês' },
                      { id: 'week', label: 'Semana' },
                      { id: 'day', label: 'Dia' }
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setCalendarMode(mode.id)}
                        aria-pressed={calendarMode === mode.id}
                        className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${calendarMode === mode.id ? 'bg-white/10 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => abrirModalNovoEvento(currentDate)}
                    className="hidden sm:flex lg:hidden items-center justify-center gap-1.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-lg shadow-cyan-500/20 shrink-0"
                  >
                    <Plus size={16} /> Novo Evento
                  </button>
                </div>
              </div>

              {/* CORPO DO CALENDÁRIO (MÊS vs GRADE HORÁRIA SEMANA/DIA) */}
              <div
                className={`bg-gradient-to-b from-white/10 to-white/5 border border-white/10 rounded-b-2xl sm:rounded-b-3xl border-t-0 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden ${
                  calendarMode === 'month' ? 'min-h-[520px] sm:min-h-[650px]' : 'h-[680px]'
                }`}
              >
                {calendarMode === 'month' ? (
                  <div className="flex-1 grid grid-cols-7 bg-black/20 overflow-y-auto">
                    {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((dia) => (
                      <div key={dia} className="bg-black/40 py-2.5 sm:py-3 text-center text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest sticky top-0 z-10 border-b border-white/10">
                        {dia}
                      </div>
                    ))}

                    {calendarDays.map((diaAtual) => {
                      const isCurrentMonth = isSameMonth(diaAtual, currentDate);
                      const isToday = isSameDay(diaAtual, new Date());
                      const dataString = format(diaAtual, 'yyyy-MM-dd');

                      const eventosDia = eventosDoDia(dataString);
                      const transacoesDia = transacoesDoDia(dataString);
                      const tarefasDia = tarefasPendentesDoDia(dataString);
                      const resumoDia = resumirTransacoes(transacoesDia);
                      const totalItens = eventosDia.length + transacoesDia.length + tarefasDia.length;

                      const corPillFinanceiro =
                        resumoDia.receitas > 0 && resumoDia.despesas > 0
                          ? 'bg-slate-800/90 border-cyan-400 text-slate-200 hover:bg-slate-800'
                          : resumoDia.despesas > 0
                            ? 'bg-rose-500/15 border-rose-500 text-rose-300 hover:bg-rose-500/25'
                            : 'bg-emerald-500/15 border-emerald-500 text-emerald-300 hover:bg-emerald-500/25';

                      return (
                        <div
                          key={dataString}
                          role="button"
                          tabIndex={0}
                          aria-label={`${format(diaAtual, "d 'de' MMMM", { locale: ptBR })}: ${totalItens} itens`}
                          onClick={() => abrirDia(diaAtual, 'all')}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              abrirDia(diaAtual, 'all');
                            }
                          }}
                          className={`p-1.5 sm:p-3 border-b border-r border-white/5 hover:bg-white/5 transition-colors group relative flex flex-col min-w-0 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-500/60 min-h-[75px] sm:min-h-[125px] ${
                            isCurrentMonth ? 'bg-transparent' : 'bg-black/60'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                            <span
                              className={`text-[10px] sm:text-xs font-bold w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-full ${
                                isToday
                                  ? 'bg-cyan-500 text-white shadow-[0_0_10px_rgba(6,182,212,0.5)]'
                                  : isCurrentMonth
                                    ? 'text-slate-200'
                                    : 'text-slate-600'
                              }`}
                            >
                              {format(diaAtual, 'd')}
                            </span>

                            {eventosDia.length > 2 && (
                              <span className="hidden sm:inline-block text-[9px] font-bold bg-white/10 text-slate-300 px-1.5 py-0.5 rounded">
                                +{eventosDia.length - 2}
                              </span>
                            )}

                            {totalItens > 0 && (
                              <div className="sm:hidden flex items-center gap-0.5 mt-1 mr-0.5">
                                {eventosDia.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>}
                                {transacoesDia.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>}
                                {tarefasDia.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>}
                              </div>
                            )}
                          </div>

                          <div className="hidden sm:flex flex-col gap-1 overflow-hidden flex-1">
                            {eventosDia.slice(0, 2).map((evento) => {
                              const style = getCategoryStyle(evento.category);
                              const horarioLabel = evento.time
                                ? `${evento.time.substring(0, 5)}${evento.end_time ? `–${evento.end_time.substring(0, 5)}` : ''}`
                                : '';
                              return (
                                <button
                                  key={`ev-${evento.id}`}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEditClick(evento);
                                  }}
                                  className={`w-full text-left px-1.5 py-0.5 sm:px-2 sm:py-1 border-l-2 text-[9px] sm:text-[10px] font-bold rounded overflow-hidden flex items-center gap-1 relative z-10 hover:brightness-125 transition-all ${style.badge} ${evento.is_completed ? 'opacity-60 line-through' : ''}`}
                                  title={horarioLabel ? `${horarioLabel} · ${evento.title}` : evento.title}
                                >
                                  {evento.time && (
                                    <span className="opacity-75 font-mono tracking-wider shrink-0">
                                      {evento.time.substring(0, 5)}
                                    </span>
                                  )}
                                  <span className="truncate">{evento.title}</span>
                                </button>
                              );
                            })}

                            {transacoesDia.length > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  abrirDia(diaAtual, 'finance');
                                }}
                                title={`Ver caixa do dia (${transacoesDia.length} movimentações)`}
                                className={`w-full text-left px-1.5 py-0.5 sm:px-2 sm:py-1 border-l-2 text-[9px] sm:text-[10px] font-bold rounded flex justify-between gap-1 items-center overflow-hidden relative z-10 transition-colors ${corPillFinanceiro}`}
                              >
                                <span className="flex items-center gap-1 min-w-0">
                                  <Wallet size={10} className="shrink-0 opacity-80" />
                                  <span className="truncate">Caixa ({transacoesDia.length})</span>
                                  {resumoDia.temPendente && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                                  )}
                                </span>
                                <span className="hidden xl:inline font-mono text-[9px] shrink-0">
                                  {resumoDia.saldo >= 0 ? '+' : '-'}R${Math.round(Math.abs(resumoDia.saldo))}
                                </span>
                              </button>
                            )}
                          </div>

                          {totalItens > 0 && (
                            <div className="absolute bottom-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity hidden sm:flex pointer-events-none">
                              <span className="text-[10px] font-bold text-cyan-300 flex items-center gap-1 bg-slate-950/90 border border-cyan-500/40 px-2 py-0.5 rounded-md shadow-lg">
                                <Eye size={11} /> {totalItens}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <AgendaTimeGrid
                    days={calendarDays}
                    eventosDoDia={eventosDoDia}
                    transacoesDoDia={transacoesDoDia}
                    tarefasPendentesDoDia={tarefasPendentesDoDia}
                    getCategoryStyle={getCategoryStyle}
                    onSlotClick={(day, horaStr) => abrirModalNovoEvento(day, horaStr)}
                    onEventClick={(ev) => handleEditClick(ev)}
                    onDayHeaderClick={(day) => abrirDia(day, 'all')}
                    onFinanceClick={(day) => abrirDia(day, 'finance')}
                  />
                )}
              </div>
            </div>
          </div>
          </>
        )}

        {/* ================= ABA 2: INBOX DIÁRIO ================= */}
        {activeTab === 'inbox' && (
          <>
            <div className="w-full flex flex-col md:flex-row justify-between items-center gap-4 bg-black/20 p-4 sm:p-5 border border-white/10 rounded-t-2xl sm:rounded-t-3xl transition-all">
              <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-5 w-full md:w-auto">
                <h2 className="text-lg sm:text-xl font-bold text-white capitalize text-center sm:text-left min-w-[200px] flex items-center justify-center sm:justify-start gap-2">
                  <CheckSquare size={20} className="text-cyan-400" /> Tarefas do Dia
                </h2>

                <div className="flex items-center justify-center gap-2 bg-white/5 p-1 rounded-xl border border-white/5 w-full sm:w-auto">
                  <button type="button" onClick={prevPeriod} aria-label="Dia anterior" className="p-2 hover:bg-white/10 rounded-lg text-slate-300 transition-colors">
                    <ChevronLeft size={18} />
                  </button>
                  <span className="px-3 py-1 text-sm font-bold text-cyan-300 capitalize min-w-[90px] text-center tracking-wide">
                    {format(currentDate, 'dd MMM', { locale: ptBR })}
                  </span>
                  <button type="button" onClick={goToToday} className="px-4 py-1.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors">
                    Hoje
                  </button>
                  <button type="button" onClick={nextPeriod} aria-label="Próximo dia" className="p-2 hover:bg-white/10 rounded-lg text-slate-300 transition-colors">
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-black/40 px-4 py-2 rounded-xl border border-white/5 w-full md:w-auto justify-between sm:justify-center">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-2">
                  <ListTodo size={14} className="text-cyan-400" />
                  {tarefasDoDiaSelecionado.filter((t) => !t.completed).length} pendentes
                </span>
                <span className="text-xs font-mono font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-md border border-cyan-500/20">
                  {inboxProgress}% concluído
                </span>
              </div>
            </div>

            <div className="w-full bg-gradient-to-b from-white/10 to-white/5 border border-white/10 border-t-0 p-5 sm:p-8 rounded-b-2xl sm:rounded-b-3xl backdrop-blur-xl shadow-2xl flex flex-col min-h-[500px] h-[700px]">
              <div className="max-w-4xl mx-auto w-full flex flex-col h-full">

                {tarefasDoDiaSelecionado.length > 0 && (
                  <div className="mb-5">
                    <div className="w-full h-2 bg-black/40 rounded-full overflow-hidden border border-white/5">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500"
                        style={{ width: `${inboxProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <form onSubmit={handleAddInboxTaskWithDate} className="flex flex-col sm:flex-row gap-3 mb-6">
                  <input
                    type="text"
                    aria-label="Nova tarefa"
                    value={newInboxTitle}
                    onChange={(e) => setNewInboxTitle(e.target.value)}
                    placeholder="Ex: Revisar artigo, enviar relatório, ligar para orientadora..."
                    className="flex-1 bg-black/40 border border-white/10 rounded-xl p-3.5 sm:p-4 text-base sm:text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all placeholder:text-slate-600 shadow-inner"
                  />
                  <button type="submit" disabled={!newInboxTitle.trim()} className="px-6 py-3.5 sm:py-4 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 text-white rounded-xl shadow-lg shadow-cyan-500/25 transition-all font-bold text-sm flex items-center justify-center gap-2 shrink-0">
                    <Plus size={18} /> <span>Adicionar Tarefa</span>
                  </button>
                </form>

                <div className="flex-1 overflow-y-auto space-y-3 custom-scrollbar pr-1 sm:pr-2">
                  {tarefasDoDiaSelecionado.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500 gap-4">
                      <div className="p-5 bg-black/20 rounded-full border border-white/5">
                        <CheckSquare size={40} className="opacity-40 text-cyan-500/50" />
                      </div>
                      <p className="text-sm font-medium">Nenhuma tarefa programada para este dia.</p>
                    </div>
                  ) : (
                    tarefasDoDiaSelecionado.map((task) => {
                      const confirmKey = `inbox-${task.id}`;
                      const isConfirming = confirmDeleteId === confirmKey;
                      const isEditingThis = editingInboxId === task.id;
                      const atrasada = visualizandoHoje && !task.completed && task.date && task.date < hojeISO;

                      return (
                        <div
                          key={task.id}
                          className={`group flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 sm:p-4 rounded-2xl border transition-all duration-200 ${
                            isEditingThis
                              ? 'bg-black/50 border-cyan-500/40 shadow-lg shadow-cyan-500/5'
                              : task.completed
                                ? 'bg-black/20 border-white/5 opacity-60'
                                : atrasada
                                  ? 'bg-amber-500/5 border-amber-500/25 hover:border-amber-500/40 shadow-lg'
                                  : 'bg-white/5 border-white/10 hover:border-white/20 hover:bg-white/10 shadow-lg'
                          }`}
                        >
                          {isEditingThis ? (
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full">
                              <input
                                autoFocus
                                type="text"
                                aria-label="Título da tarefa"
                                value={editInboxTitle}
                                onChange={(e) => setEditInboxTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveEditInbox(task.id);
                                  if (e.key === 'Escape') setEditingInboxId(null);
                                }}
                                className="flex-1 bg-black/60 border border-cyan-500/40 rounded-xl px-3.5 py-2 text-base sm:text-sm text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                                placeholder="Título da tarefa..."
                              />
                              <div className="flex items-center gap-2">
                                <input
                                  type="date"
                                  aria-label="Data da tarefa"
                                  value={editInboxDate}
                                  onChange={(e) => setEditInboxDate(e.target.value)}
                                  className="bg-black/60 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 [color-scheme:dark]"
                                  title="Reagendar data da tarefa"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditInbox(task.id)}
                                  className="px-3.5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 shrink-0"
                                >
                                  <Check size={15} /> Salvar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingInboxId(null)}
                                  aria-label="Cancelar edição"
                                  className="p-2 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl shrink-0"
                                  title="Cancelar"
                                >
                                  <X size={16} />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                                <input
                                  type="checkbox"
                                  aria-label={`Concluir "${task.title}"`}
                                  checked={Boolean(task.completed)}
                                  onChange={() => runAction(() => toggleInboxTask(task.id, task.completed))}
                                  className="w-5 h-5 rounded border-white/20 bg-black/40 text-cyan-500 focus:ring-cyan-500/50 focus:ring-offset-slate-900 cursor-pointer shrink-0 transition-colors"
                                />
                                <span
                                  onDoubleClick={() => handleStartEditInbox(task)}
                                  title="Duplo clique para editar"
                                  className={`flex-1 text-sm sm:text-base font-medium truncate cursor-pointer ${task.completed ? 'line-through text-slate-500' : 'text-slate-200'}`}
                                >
                                  {task.title}
                                </span>
                                {atrasada && (
                                  <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                    Atrasada · {format(parseISO(task.date), 'dd/MM')}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-end gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditInbox(task)}
                                  title="Editar Tarefa"
                                  aria-label="Editar tarefa"
                                  className="p-2 rounded-xl text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors"
                                >
                                  <Edit2 size={16} />
                                </button>
                                <DeleteButton
                                  confirming={isConfirming}
                                  onClick={() => triggerSafeDelete(confirmKey, () => deleteInboxTask(task.id))}
                                  title="Excluir tarefa"
                                  className="p-2 rounded-xl text-xs"
                                />
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* ================= ABA 3: KANBAN ================= */}
        {activeTab === 'projects' && (
          <AgendaKanbanBoard
            kanbanTasks={kanbanTasks}
            query={query}
            dragOverCol={dragOverCol}
            setDragOverCol={setDragOverCol}
            confirmDeleteId={confirmDeleteId}
            editingKanbanId={editingKanbanId}
            setEditingKanbanId={setEditingKanbanId}
            editKanbanTitle={editKanbanTitle}
            setEditKanbanTitle={setEditKanbanTitle}
            addingKanbanCol={addingKanbanCol}
            setAddingKanbanCol={setAddingKanbanCol}
            newKanbanTitle={newKanbanTitle}
            setNewKanbanTitle={setNewKanbanTitle}
            onMoveTask={moveTask}
            onDeleteTask={deleteKanbanTask}
            onStartEdit={handleStartEditKanban}
            onSaveEdit={handleSaveEditKanban}
            onAddSubmit={handleAddKanbanSubmit}
            triggerSafeDelete={triggerSafeDelete}
            runAction={runAction}
          />
        )}
      </main>

      {/* ================= MODAL DE DETALHES DO DIA / CAIXA ================= */}
      {selectedDayModal.isOpen && selectedDayModal.date && (
        <AgendaDayModal
          date={selectedDayModal.date}
          isFinanceOnly={isFinanceOnly}
          eventosModal={eventosModal}
          tarefasModal={tarefasModal}
          transacoesModal={transacoesModal}
          resumoCaixaModal={resumoCaixaModal}
          confirmDeleteId={confirmDeleteId}
          editingInboxId={editingInboxId}
          setEditingInboxId={setEditingInboxId}
          editInboxTitle={editInboxTitle}
          setEditInboxTitle={setEditInboxTitle}
          onClose={fecharDiaModal}
          onSwitchToAllFocus={() => setSelectedDayModal((prev) => ({ ...prev, focus: 'all' }))}
          onScheduleNewOnDate={(targetDate) => {
            fecharDiaModal();
            abrirModalNovoEvento(targetDate);
          }}
          onToggleEvent={toggleItemCompletion}
          onEditEvent={handleEditClick}
          onDeleteEvent={deleteAgendaItem}
          onToggleInbox={toggleInboxTask}
          onStartEditInbox={handleStartEditInbox}
          onSaveEditInbox={handleSaveEditInbox}
          onDeleteInbox={deleteInboxTask}
          onToggleTransaction={toggleTransactionStatus}
          onOpenInboxForDate={(date) => {
            setCurrentDate(date);
            setActiveTab('inbox');
            fecharDiaModal();
          }}
          onOpenDayViewForDate={(date) => {
            setCurrentDate(date);
            setCalendarMode('day');
            fecharDiaModal();
          }}
          triggerSafeDelete={triggerSafeDelete}
          runAction={runAction}
        />
      )}

      {/* ================= MODAL DE CRIAR / EDITAR EVENTOS ================= */}
      {isModalOpen && (
        <AgendaEventModal
          editingId={editingId}
          newItem={newItem}
          setNewItem={setNewItem}
          formError={formError}
          setFormError={setFormError}
          isSubmitting={isSubmitting}
          isRecurring={isRecurring}
          setIsRecurring={setIsRecurring}
          recurrenceType={recurrenceType}
          setRecurrenceType={setRecurrenceType}
          recurrenceEndDate={recurrenceEndDate}
          setRecurrenceEndDate={setRecurrenceEndDate}
          recorrencia={recorrencia}
          onSubmit={handleAddSubmit}
          onClose={fecharModalFormulario}
        />
      )}
    </div>
  );
}