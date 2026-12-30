// src/store/useGoogleCalendarStore.js
import { create } from 'zustand';
import {
  isGoogleCalendarConfigured,
  requestGoogleAccessToken,
  revokeGoogleAccessToken,
  pushEventToGoogleCalendar,
  syncGoogleAndBastian
} from '../services/googleCalendarService';
import { getLocalTodayISO } from './storeHelpers';

export const useGoogleCalendarStore = create((set, get) => ({
  configured: isGoogleCalendarConfigured(),
  accessToken: null,
  expiresAt: 0,
  connected: false,
  syncing: false,
  lastSyncAt: null,
  lastSyncSummary: null, // { imported, exported, totalGoogle }
  error: null,

  hasValidToken: () => {
    const { accessToken, expiresAt } = get();
    return Boolean(accessToken && Date.now() < expiresAt);
  },

  connect: async () => {
    set({ syncing: true, error: null });
    try {
      const { accessToken, expiresAt } = await requestGoogleAccessToken();
      set({
        accessToken,
        expiresAt,
        connected: true,
        syncing: false,
        error: null
      });
      return true;
    } catch (err) {
      set({
        syncing: false,
        error: err?.message || 'Não foi possível conectar ao Google Calendar.'
      });
      throw err;
    }
  },

  disconnect: () => {
    const { accessToken } = get();
    revokeGoogleAccessToken(accessToken);
    set({
      accessToken: null,
      expiresAt: 0,
      connected: false,
      syncing: false,
      lastSyncSummary: null,
      error: null
    });
  },

  syncNow: async ({ agendaItems, addAgendaItem }) => {
    if (get().syncing) return null;

    if (!get().hasValidToken()) {
      await get().connect();
    }

    const token = get().accessToken;
    if (!token) return null;

    set({ syncing: true, error: null });
    try {
      const summary = await syncGoogleAndBastian({
        accessToken: token,
        agendaItems,
        addAgendaItem,
        todayISO: getLocalTodayISO()
      });

      set({
        syncing: false,
        lastSyncAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        lastSyncSummary: summary,
        error: null
      });
      return summary;
    } catch (err) {
      const expired = /expirada/i.test(err?.message || '');
      set({
        syncing: false,
        ...(expired ? { accessToken: null, expiresAt: 0, connected: false } : {}),
        error: err?.message || 'Falha ao sincronizar com o Google Calendar.'
      });
      throw err;
    }
  },

  // Espelha silenciosamente novos compromissos do Bastian para o Google Calendar quando conectado
  pushEventsIfConnected: async (items = []) => {
    if (!get().hasValidToken()) return;
    const token = get().accessToken;
    const lista = Array.isArray(items) ? items : [items];
    for (const item of lista.slice(0, 10)) {
      if (!item?.title || !item?.date) continue;
      try {
        await pushEventToGoogleCalendar(token, item);
      } catch (err) {
        console.warn('[Bastian Google Calendar] Falha ao espelhar evento:', err?.message || err);
        if (/expirada/i.test(err?.message || '')) {
          set({ accessToken: null, expiresAt: 0, connected: false });
          break;
        }
      }
    }
  },

  reset: () => {
    const { accessToken } = get();
    revokeGoogleAccessToken(accessToken);
    set({
      accessToken: null,
      expiresAt: 0,
      connected: false,
      syncing: false,
      lastSyncAt: null,
      lastSyncSummary: null,
      error: null
    });
  }
}));
