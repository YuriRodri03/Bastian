// src/utils/exportData.js
import { parseFaturaDescription } from './financeUtils';

// Escapa célula CSV conforme RFC-4180 (usando ';' padrão Excel PT-BR)
const csvCell = (value) => {
  const str = String(value ?? '');
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const formatBRNumber = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  return num.toFixed(2).replace('.', ',');
};

/**
 * Converte lançamentos financeiros em CSV compatível com Excel em português (UTF-8 BOM + ';').
 */
export const transactionsToCSV = (transactions = []) => {
  const header = ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor (R$)', 'Status'];
  const rows = transactions.map((t) => {
    const parsed = parseFaturaDescription(t.description, t.category);
    return [
      t.date || '',
      parsed.mainTitle || t.description || '',
      t.category || 'Outros',
      t.type || '',
      formatBRNumber(t.amount),
      t.status || 'pago'
    ]
      .map(csvCell)
      .join(';');
  });

  return `\uFEFF${[header.join(';'), ...rows].join('\r\n')}`;
};

/**
 * Converte registros de saúde e treinos em CSV compatível com Excel em português.
 */
export const healthLogsToCSV = (healthLogs = []) => {
  const header = ['Data/Hora', 'Tipo', 'Título', 'Valor', 'Unidade'];
  const rows = healthLogs.map((log) =>
    [
      log.created_at ? new Date(log.created_at).toLocaleString('pt-BR') : '',
      log.type || '',
      log.title || '',
      log.value !== null && log.value !== undefined ? String(log.value).replace('.', ',') : '',
      log.unit || ''
    ]
      .map(csvCell)
      .join(';')
  );

  return `\uFEFF${[header.join(';'), ...rows].join('\r\n')}`;
};

/**
 * Monta um backup JSON estruturado com todos os dados do usuário no Bastian.
 */
export const buildFullBackupJSON = ({
  transactions = [],
  agendaItems = [],
  inboxTasks = [],
  kanbanTasks = [],
  healthLogs = [],
  fichasTreino = [],
  budgets = {},
  goals = [],
  habits = [],
  focusSessions = [],
  workoutLoads = []
} = {}) =>
  JSON.stringify(
    {
      app: 'Bastian',
      version: 2,
      exportedAt: new Date().toISOString(),
      counts: {
        transactions: transactions.length,
        agendaItems: agendaItems.length,
        inboxTasks: inboxTasks.length,
        kanbanTasks: kanbanTasks.length,
        healthLogs: healthLogs.length,
        fichasTreino: fichasTreino.length,
        budgets: Object.keys(budgets || {}).length,
        goals: goals.length,
        habits: habits.length,
        focusSessions: focusSessions.length,
        workoutLoads: workoutLoads.length
      },
      data: {
        transactions,
        agendaItems,
        inboxTasks,
        kanbanTasks,
        healthLogs,
        fichasTreino,
        budgets,
        goals,
        habits,
        focusSessions,
        workoutLoads
      }
    },
    null,
    2
  );

/**
 * Dispara o download de um arquivo gerado em memória no navegador.
 */
export const downloadFile = (content, filename, mimeType = 'text/plain;charset=utf-8') => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
