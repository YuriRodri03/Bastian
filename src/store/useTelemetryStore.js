// src/store/useTelemetryStore.js
// Registro em anel das últimas execuções do Bastian (ferramentas, protocolos, deep links, sync).
import { create } from 'zustand';

export const TELEMETRY_STORAGE_KEY = 'bastian:telemetry_logs_v1';
const MAX_LOGS = 50;

const readLogs = () => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(TELEMETRY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLogs = (logs) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(TELEMETRY_STORAGE_KEY, JSON.stringify(logs.slice(0, MAX_LOGS)));
  } catch {
    /* ignore */
  }
};

export const useTelemetryStore = create((set, get) => ({
  logs: readLogs(),

  recordEvent: ({ type = 'tool', name = '', status = 'ok', summary = '' }) => {
    const entry = {
      id: `tel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      ts: new Date().toISOString(),
      type,
      name: String(name || '').trim() || 'system',
      status,
      summary: String(summary || '').slice(0, 180)
    };
    const next = [entry, ...get().logs].slice(0, MAX_LOGS);
    writeLogs(next);
    set({ logs: next });
    return entry;
  },

  clearLogs: () => {
    writeLogs([]);
    set({ logs: [] });
  }
}));
