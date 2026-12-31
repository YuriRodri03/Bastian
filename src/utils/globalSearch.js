// src/utils/globalSearch.js
// Busca global unificada em todos os módulos do Bastian (usada no Ctrl+K CommandPalette).
import { norm } from '../services/bastian/helpers';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const searchAcrossBastian = (
  rawQuery,
  {
    transactions = [],
    agendaItems = [],
    inboxTasks = [],
    kanbanTasks = [],
    fichasTreino = [],
    memories = [],
    hideValues = false,
    limit = 8
  } = {}
) => {
  const q = norm(rawQuery);
  if (!q || q.length < 2) return [];

  const results = [];

  for (const t of transactions) {
    const desc = String(t.description || '').split(' [')[0];
    const hay = norm(`${desc} ${t.category || ''} ${t.date || ''}`);
    if (hay.includes(q)) {
      const val = hideValues ? 'R$ •••' : BRL.format(Number(t.amount) || 0);
      results.push({
        id: `tx-${t.id}`,
        module: 'Financeiro',
        route: '/financeiro',
        title: desc || t.category || 'Transação',
        subtitle: `${t.type === 'receita' ? '+' : '-'}${val} · ${t.category || 'Geral'} · ${String(t.date || '').slice(0, 10)}`
      });
    }
    if (results.length >= limit * 2) break;
  }

  for (const a of agendaItems) {
    const hay = norm(`${a.title || ''} ${a.date || ''} ${a.time || ''}`);
    if (hay.includes(q)) {
      results.push({
        id: `ag-${a.id}`,
        module: 'Agenda',
        route: '/agenda',
        title: a.title || 'Compromisso',
        subtitle: `${String(a.date || '').slice(0, 10)}${a.time ? ` às ${String(a.time).slice(0, 5)}` : ''}`
      });
    }
  }

  for (const task of inboxTasks) {
    if (norm(task.title || '').includes(q)) {
      results.push({
        id: `inb-${task.id}`,
        module: 'Inbox',
        route: '/agenda',
        title: task.title,
        subtitle: task.completed ? 'Concluída' : `Pendente${task.date ? ` · ${task.date}` : ''}`
      });
    }
  }

  for (const card of kanbanTasks) {
    if (norm(`${card.title || ''} ${card.status || ''}`).includes(q)) {
      results.push({
        id: `kb-${card.id}`,
        module: 'Kanban',
        route: '/agenda',
        title: card.title,
        subtitle: `Coluna: ${card.status || 'backlog'}`
      });
    }
  }

  for (const ficha of fichasTreino) {
    const exNomes = (ficha.exercicios || []).map((e) => e.nome).join(' ');
    if (norm(`${ficha.title || ''} ${exNomes}`).includes(q)) {
      results.push({
        id: `tr-${ficha.id}`,
        module: 'Treino',
        route: '/treino',
        title: ficha.title,
        subtitle: `${(ficha.exercicios || []).length} exercícios`
      });
    }
  }

  for (const mem of memories) {
    if (norm(`${mem.content || ''} ${mem.category || ''}`).includes(q)) {
      results.push({
        id: `mem-${mem.id}`,
        module: 'Memória',
        action: 'open_memories',
        title: mem.content,
        subtitle: `Categoria: ${mem.category || 'geral'}`
      });
    }
  }

  return results.slice(0, limit);
};
