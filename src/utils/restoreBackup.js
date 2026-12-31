// src/utils/restoreBackup.js
// Valida e restaura arquivos de backup JSON exportados pelo Bastian (v1 e v2),
// evitando duplicatas em registros de nuvem e mesclando preferências locais com segurança.

const norm = (str) =>
  String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Valida e interpreta o texto de um arquivo de backup JSON do Bastian.
 */
export function parseAndValidateBackupJSON(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(String(rawText || ''));
  } catch {
    throw new Error('Arquivo inválido: não é um JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Estrutura de backup inválida.');
  }

  if (parsed.app !== 'Bastian' || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('Este arquivo não parece ser um backup oficial do Bastian.');
  }

  const d = parsed.data;
  return {
    version: Number(parsed.version) || 1,
    exportedAt: parsed.exportedAt || null,
    data: {
      transactions: Array.isArray(d.transactions) ? d.transactions : [],
      agendaItems: Array.isArray(d.agendaItems) ? d.agendaItems : [],
      inboxTasks: Array.isArray(d.inboxTasks) ? d.inboxTasks : [],
      kanbanTasks: Array.isArray(d.kanbanTasks) ? d.kanbanTasks : [],
      healthLogs: Array.isArray(d.healthLogs) ? d.healthLogs : [],
      fichasTreino: Array.isArray(d.fichasTreino) ? d.fichasTreino : [],
      budgets: d.budgets && typeof d.budgets === 'object' && !Array.isArray(d.budgets) ? d.budgets : null,
      goals: Array.isArray(d.goals) ? d.goals : null,
      habits: Array.isArray(d.habits) ? d.habits : null,
      focusSessions: Array.isArray(d.focusSessions) ? d.focusSessions : null,
      workoutLoads: Array.isArray(d.workoutLoads) ? d.workoutLoads : null
    }
  };
}

/**
 * Restaura um backup validado de forma idempotente (pula registros que já existem por assinatura).
 * Recebe os stores (ou mocks nos testes) via injeção de dependência para facilitar testes unitários.
 */
export async function restoreBackupPayload(parsedBackup, stores = {}) {
  const data = parsedBackup?.data || {};
  const restored = {
    transactions: 0,
    agendaItems: 0,
    inboxTasks: 0,
    kanbanTasks: 0,
    healthLogs: 0,
    fichasTreino: 0,
    preferences: 0
  };
  const skipped = {
    transactions: 0,
    agendaItems: 0,
    inboxTasks: 0,
    kanbanTasks: 0,
    healthLogs: 0
  };

  // 1. Preferências locais (orçamentos, metas, hábitos, foco, cargas)
  if (data.budgets && stores.budgetStore?.setBudgets) {
    const merged = { ...(stores.budgetStore.budgets || {}), ...data.budgets };
    stores.budgetStore.setBudgets(merged);
    restored.preferences += Object.keys(data.budgets).length;
  }

  if (data.goals && stores.goalStore?.setGoals) {
    const existing = stores.goalStore.goals || [];
    const ids = new Set(existing.map((g) => g.id));
    const merged = [...existing, ...data.goals.filter((g) => g?.id && !ids.has(g.id))];
    stores.goalStore.setGoals(merged);
    restored.preferences += data.goals.length;
  }

  if (data.habits && stores.habitStore?.setHabits) {
    const existing = stores.habitStore.habits || [];
    const ids = new Set(existing.map((h) => h.id));
    const merged = [...existing, ...data.habits.filter((h) => h?.id && !ids.has(h.id))];
    stores.habitStore.setHabits(merged);
    restored.preferences += data.habits.length;
  }

  if (data.focusSessions && stores.pomodoroStore?.setFocusSessions) {
    const existing = stores.pomodoroStore.focusSessions || [];
    const ids = new Set(existing.map((s) => s.id));
    const merged = [...existing, ...data.focusSessions.filter((s) => s?.id && !ids.has(s.id))];
    stores.pomodoroStore.setFocusSessions(merged);
    restored.preferences += data.focusSessions.length;
  }

  if (data.workoutLoads && stores.workoutLoadStore?.setWorkoutSessions) {
    const existing = stores.workoutLoadStore.sessions || [];
    const ids = new Set(existing.map((s) => s.id));
    const merged = [...existing, ...data.workoutLoads.filter((s) => s?.id && !ids.has(s.id))];
    stores.workoutLoadStore.setWorkoutSessions(merged);
    restored.preferences += data.workoutLoads.length;
  }

  // 2. Fichas de treino (evita duplicatas por título normalizado)
  if (data.fichasTreino.length > 0 && stores.fitnessStore?.addFichaTreino) {
    const existingTitles = new Set((stores.fitnessStore.fichasTreino || []).map((f) => norm(f.title)));
    for (const ficha of data.fichasTreino) {
      if (!ficha?.title || existingTitles.has(norm(ficha.title))) continue;
      stores.fitnessStore.addFichaTreino(ficha.title, ficha.exercicios || []);
      existingTitles.add(norm(ficha.title));
      restored.fichasTreino += 1;
    }
  }

  // 3. Transações financeiras (dedup por data + tipo + centavos + descrição normalizada)
  if (data.transactions.length > 0 && stores.financeStore?.addTransaction) {
    const txSig = (t) =>
      `${String(t.date || '').slice(0, 10)}|${t.type}|${Math.round(Math.abs(Number(t.amount) || 0) * 100)}|${norm(t.description)}`;
    const existing = new Set((stores.financeStore.transactions || []).map(txSig));

    for (const tx of data.transactions) {
      if (!tx?.description || !tx?.date || !Number(tx?.amount)) continue;
      const sig = txSig(tx);
      if (existing.has(sig)) {
        skipped.transactions += 1;
        continue;
      }
      await stores.financeStore.addTransaction({
        description: tx.description,
        amount: Number(tx.amount),
        type: tx.type === 'receita' ? 'receita' : 'despesa',
        category: tx.category || 'Outros',
        date: String(tx.date).slice(0, 10),
        status: tx.status || 'pago'
      });
      existing.add(sig);
      restored.transactions += 1;
    }
  }

  // 4. Compromissos da Agenda (dedup por data + horário + título)
  if (data.agendaItems.length > 0 && stores.agendaStore?.addAgendaItem) {
    const agSig = (a) => `${String(a.date || '').slice(0, 10)}|${a.time || ''}|${norm(a.title)}`;
    const existing = new Set((stores.agendaStore.agendaItems || []).map(agSig));

    for (const item of data.agendaItems) {
      if (!item?.title || !item?.date) continue;
      const sig = agSig(item);
      if (existing.has(sig)) {
        skipped.agendaItems += 1;
        continue;
      }
      await stores.agendaStore.addAgendaItem({
        title: item.title,
        date: String(item.date).slice(0, 10),
        time: item.time || null,
        end_time: item.end_time || null,
        category: item.category || 'evento',
        is_completed: Boolean(item.is_completed)
      });
      existing.add(sig);
      restored.agendaItems += 1;
    }
  }

  // 5. Tarefas do Inbox (em lote, dedup por data + título)
  if (data.inboxTasks.length > 0 && stores.inboxStore?.addInboxTask) {
    const inSig = (t) => `${String(t.date || '').slice(0, 10)}|${norm(t.title)}`;
    const existing = new Set((stores.inboxStore.inboxTasks || []).map(inSig));
    const toInsert = [];

    for (const task of data.inboxTasks) {
      if (!task?.title) continue;
      const sig = inSig(task);
      if (existing.has(sig)) {
        skipped.inboxTasks += 1;
        continue;
      }
      existing.add(sig);
      toInsert.push({ title: task.title, date: task.date ? String(task.date).slice(0, 10) : undefined });
    }
    if (toInsert.length > 0) {
      await stores.inboxStore.addInboxTask(toInsert);
      restored.inboxTasks = toInsert.length;
    }
  }

  // 6. Cartões do Kanban (em lote, dedup por título + status)
  if (data.kanbanTasks.length > 0 && stores.kanbanStore?.addTask) {
    const kbSig = (k) => `${k.status || 'backlog'}|${norm(k.title)}`;
    const existing = new Set((stores.kanbanStore.tasks || []).map(kbSig));
    const toInsert = [];

    for (const card of data.kanbanTasks) {
      if (!card?.title) continue;
      const sig = kbSig(card);
      if (existing.has(sig)) {
        skipped.kanbanTasks += 1;
        continue;
      }
      existing.add(sig);
      toInsert.push({
        title: card.title,
        status: ['backlog', 'in-progress', 'done'].includes(card.status) ? card.status : 'backlog'
      });
    }
    if (toInsert.length > 0) {
      await stores.kanbanStore.addTask(toInsert);
      restored.kanbanTasks = toInsert.length;
    }
  }

  // 7. Logs de Saúde (dedup por tipo + título + valor + dia)
  if (data.healthLogs.length > 0 && stores.fitnessStore?.addHealthLog) {
    const hlSig = (h) =>
      `${h.type}|${norm(h.title)}|${Number(h.value) || 0}|${String(h.created_at || h.date || '').slice(0, 10)}`;
    const existing = new Set((stores.fitnessStore.healthLogs || []).map(hlSig));

    for (const log of data.healthLogs) {
      if (!log?.type || !log?.title) continue;
      const sig = hlSig(log);
      if (existing.has(sig)) {
        skipped.healthLogs += 1;
        continue;
      }
      await stores.fitnessStore.addHealthLog(log.type, log.title, log.value, log.unit);
      existing.add(sig);
      restored.healthLogs += 1;
    }
  }

  const totalRestored = Object.values(restored).reduce((acc, n) => acc + n, 0);
  const totalSkipped = Object.values(skipped).reduce((acc, n) => acc + n, 0);

  return { restored, skipped, totalRestored, totalSkipped };
}
