// src/components/agenda/agendaHelpers.js
import { format, addMonths, addWeeks, addDays, parseISO, isAfter, isValid } from 'date-fns';
import { parseFaturaDescription } from '../../utils/financeUtils';

export const EVENT_CATEGORIES = {
  evento: {
    label: 'Evento / Compromisso',
    badge: 'bg-cyan-500/15 border-cyan-500 text-cyan-200',
    card: 'bg-cyan-500/10 border-cyan-500/20 hover:bg-cyan-500/15',
    dot: 'bg-cyan-400'
  },
  aula: {
    label: 'Aula / Estudo',
    badge: 'bg-purple-500/15 border-purple-500 text-purple-200',
    card: 'bg-purple-500/10 border-purple-500/20 hover:bg-purple-500/15',
    dot: 'bg-purple-400'
  },
  reuniao: {
    label: 'Trabalho / Reunião',
    badge: 'bg-indigo-500/15 border-indigo-500 text-indigo-200',
    card: 'bg-indigo-500/10 border-indigo-500/20 hover:bg-indigo-500/15',
    dot: 'bg-indigo-400'
  },
  tarefa: {
    label: 'Tarefa / Prazo',
    badge: 'bg-amber-500/15 border-amber-500 text-amber-200',
    card: 'bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/15',
    dot: 'bg-amber-400'
  },
  saude: {
    label: 'Saúde / Treino',
    badge: 'bg-rose-500/15 border-rose-500 text-rose-200',
    card: 'bg-rose-500/10 border-rose-500/20 hover:bg-rose-500/15',
    dot: 'bg-rose-400'
  },
  financeiro: {
    label: 'Financeiro / Pagamento',
    badge: 'bg-emerald-500/15 border-emerald-500 text-emerald-200',
    card: 'bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/15',
    dot: 'bg-emerald-400'
  },
  lazer: {
    label: 'Lazer / Social',
    badge: 'bg-fuchsia-500/15 border-fuchsia-500 text-fuchsia-200',
    card: 'bg-fuchsia-500/10 border-fuchsia-500/20 hover:bg-fuchsia-500/15',
    dot: 'bg-fuchsia-400'
  },
  lembrete: {
    label: 'Lembrete',
    badge: 'bg-slate-500/20 border-slate-400 text-slate-200',
    card: 'bg-slate-500/10 border-slate-500/20 hover:bg-slate-500/15',
    dot: 'bg-slate-400'
  }
};

export const KANBAN_COLUMNS = [
  { id: 'backlog', label: 'Backlog', color: 'bg-slate-400', border: 'border-slate-400/30', next: 'in-progress', prev: null },
  { id: 'in-progress', label: 'Em Andamento', color: 'bg-cyan-400', border: 'border-cyan-400/30', next: 'done', prev: 'backlog' },
  { id: 'done', label: 'Concluído', color: 'bg-emerald-400', border: 'border-emerald-400/30', next: null, prev: 'in-progress' }
];

export const MAX_RECORRENCIAS = 366;
export const ERRO_PADRAO = 'Não foi possível concluir a ação. Tente novamente.';

export const getCategoryStyle = (cat) => EVENT_CATEGORIES[cat] || EVENT_CATEGORIES.evento;

export const sortEventsByTime = (events = []) =>
  [...events].sort((a, b) => {
    if (!a.time && !b.time) return 0;
    if (!a.time) return 1;
    if (!b.time) return -1;
    return a.time.localeCompare(b.time);
  });

export const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export const porData = (lista, getDate) => {
  const mapa = new Map();
  (lista || []).forEach((item) => {
    const data = getDate(item);
    if (!data) return;
    if (!mapa.has(data)) mapa.set(data, []);
    mapa.get(data).push(item);
  });
  return mapa;
};

export const tituloTransacao = (t) => parseFaturaDescription(t.description, t.category).mainTitle;

export const somarUmaHora = (timeStr) => {
  if (!timeStr) return '';
  const [h, m] = String(timeStr).split(':').map(Number);
  if (Number.isNaN(h)) return '';
  const total = Math.min(23 * 60 + 59, h * 60 + (Number.isNaN(m) ? 0 : m) + 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

export const resumirTransacoes = (lista = []) => {
  const receitas = lista
    .filter((t) => t.type !== 'despesa')
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  const despesas = lista
    .filter((t) => t.type === 'despesa')
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  const temPendente = lista.some((t) => (t.status || 'pago') === 'pendente');
  return { receitas, despesas, saldo: receitas - despesas, temPendente };
};

export const gerarDatasRecorrentes = (inicioISO, fimISO, tipo) => {
  const inicio = parseISO(inicioISO);
  const fim = parseISO(fimISO);
  if (!isValid(inicio) || !isValid(fim)) return { datas: [], truncado: false };

  const datas = [];
  for (let i = 0; i <= MAX_RECORRENCIAS; i++) {
    const d = tipo === 'daily' ? addDays(inicio, i) : tipo === 'weekly' ? addWeeks(inicio, i) : addMonths(inicio, i);
    if (isAfter(d, fim)) return { datas, truncado: false };
    if (i === MAX_RECORRENCIAS) return { datas, truncado: true };
    datas.push(format(d, 'yyyy-MM-dd'));
  }
  return { datas, truncado: false };
};
