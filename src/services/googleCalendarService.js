// src/services/googleCalendarService.js
// Integração com Google Calendar (OAuth GIS + Calendar API v3) + exportação .ics (RFC 5545)
// + deep-link direto para adicionar eventos no Google Calendar sem exigir configuração prévia.

import { norm } from './bastian/helpers';

const TIMEZONE = 'America/Fortaleza';
const TZ_OFFSET = '-03:00';
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

const pad2 = (n) => String(n).padStart(2, '0');

const addMinutesToHHMM = (timeStr, addMin = 60) => {
  const [h, m] = String(timeStr || '09:00').split(':').map(Number);
  if (Number.isNaN(h)) return '10:00';
  const total = Math.min(23 * 60 + 59, h * 60 + (Number.isNaN(m) ? 0 : m) + addMin);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
};

const addDaysISO = (isoDate, days = 1) => {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
};

const escapeICS = (str) =>
  String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

export const getGoogleClientId = () => String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
export const isGoogleCalendarConfigured = () => Boolean(getGoogleClientId());

/**
 * Chave determinística para evitar duplicatas na sincronização bidirecional.
 */
export const buildEventFingerprint = (title, date, time = '') => {
  const tNorm = norm(title);
  const dNorm = String(date || '').slice(0, 10);
  const hNorm = time ? String(time).slice(0, 5) : 'allday';
  return `${dNorm}|${hNorm}|${tNorm}`;
};

/**
 * Gera um link direto do Google Calendar para adicionar 1 compromisso em 1 clique (zero configuração).
 */
export const buildGoogleCalendarTemplateUrl = (item) => {
  if (!item?.title || !item?.date) return 'https://calendar.google.com/';

  const dateCompact = String(item.date).slice(0, 10).replace(/-/g, '');
  let datesParam;

  if (item.time) {
    const startHHMM = String(item.time).slice(0, 5).replace(':', '');
    const endHHMM = String(item.end_time || addMinutesToHHMM(item.time, 60))
      .slice(0, 5)
      .replace(':', '');
    datesParam = `${dateCompact}T${startHHMM}00/${dateCompact}T${endHHMM}00`;
  } else {
    const nextCompact = addDaysISO(item.date, 1).replace(/-/g, '');
    datesParam = `${dateCompact}/${nextCompact}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: item.title,
    dates: datesParam,
    ctz: TIMEZONE,
    details: 'Criado via Bastian · Centro de Comando'
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

/**
 * Converte compromissos do Bastian em um arquivo .ics válido (RFC 5545),
 * compatível com Google Calendar, Apple Calendar e Outlook.
 */
export const agendaItemsToICS = (agendaItems = []) => {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bastian//Centro de Comando//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Bastian Agenda',
    `X-WR-TIMEZONE:${TIMEZONE}`
  ];

  (agendaItems || []).forEach((item, idx) => {
    if (!item?.title || !item?.date) return;
    const dateCompact = String(item.date).slice(0, 10).replace(/-/g, '');
    const uid = `${item.id || idx}-${dateCompact}@bastian.app`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowStamp}`);

    if (item.time) {
      const startHHMM = String(item.time).slice(0, 5).replace(':', '');
      const endHHMM = String(item.end_time || addMinutesToHHMM(item.time, 60))
        .slice(0, 5)
        .replace(':', '');
      lines.push(`DTSTART;TZID=${TIMEZONE}:${dateCompact}T${startHHMM}00`);
      lines.push(`DTEND;TZID=${TIMEZONE}:${dateCompact}T${endHHMM}00`);
    } else {
      const nextCompact = addDaysISO(item.date, 1).replace(/-/g, '');
      lines.push(`DTSTART;VALUE=DATE:${dateCompact}`);
      lines.push(`DTEND;VALUE=DATE:${nextCompact}`);
    }

    lines.push(`SUMMARY:${escapeICS(item.title)}`);
    if (item.category) {
      lines.push(`CATEGORIES:${escapeICS(String(item.category).toUpperCase())}`);
    }
    lines.push(`STATUS:${item.is_completed ? 'COMPLETED' : 'CONFIRMED'}`);
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
};

/**
 * Converte um evento retornado pela Google Calendar API v3 para o formato do Bastian.
 */
export const mapGoogleEventToBastian = (gEvent) => {
  if (!gEvent || gEvent.status === 'cancelled') return null;
  const title = String(gEvent.summary || '').trim();
  if (!title) return null;

  const startDT = gEvent.start?.dateTime;
  const startDate = gEvent.start?.date;

  if (startDT) {
    const dt = new Date(startDT);
    if (Number.isNaN(dt.getTime())) return null;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(dt);
    const get = (t) => parts.find((p) => p.type === t)?.value || '00';
    const date = `${get('year')}-${get('month')}-${get('day')}`;
    const time = `${pad2(Number(get('hour')) % 24)}:${get('minute')}`;

    let end_time = null;
    if (gEvent.end?.dateTime) {
      const endDt = new Date(gEvent.end.dateTime);
      if (!Number.isNaN(endDt.getTime())) {
        const eParts = new Intl.DateTimeFormat('en-CA', {
          timeZone: TIMEZONE,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).formatToParts(endDt);
        const eGet = (t) => eParts.find((p) => p.type === t)?.value || '00';
        end_time = `${pad2(Number(eGet('hour')) % 24)}:${eGet('minute')}`;
      }
    }

    return { title, date, time, end_time, category: 'evento', googleId: gEvent.id };
  }

  if (startDate) {
    return {
      title,
      date: String(startDate).slice(0, 10),
      time: null,
      end_time: null,
      category: 'evento',
      googleId: gEvent.id
    };
  }

  return null;
};

/**
 * Converte um compromisso do Bastian para o corpo JSON esperado pela Google Calendar API v3.
 */
export const mapBastianEventToGoogle = (item) => {
  const dateStr = String(item.date || '').slice(0, 10);
  const body = {
    summary: String(item.title || '').trim(),
    description: 'Sincronizado pelo Bastian · Centro de Comando'
  };

  if (item.time) {
    const startHHMM = String(item.time).slice(0, 5);
    const endHHMM = String(item.end_time || addMinutesToHHMM(startHHMM, 60)).slice(0, 5);
    body.start = { dateTime: `${dateStr}T${startHHMM}:00${TZ_OFFSET}`, timeZone: TIMEZONE };
    body.end = { dateTime: `${dateStr}T${endHHMM}:00${TZ_OFFSET}`, timeZone: TIMEZONE };
  } else {
    body.start = { date: dateStr };
    body.end = { date: addDaysISO(dateStr, 1) };
  }

  return body;
};

let gisLoadPromise = null;
const loadGoogleIdentityScript = () => {
  if (typeof window === 'undefined') return Promise.reject(new Error('Ambiente sem navegador.'));
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Não foi possível carregar o script de login do Google.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
};

export const requestGoogleAccessToken = async () => {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error('Configure VITE_GOOGLE_CLIENT_ID na Vercel para conectar ao Google Calendar.');
  }

  await loadGoogleIdentityScript();

  return new Promise((resolve, reject) => {
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: CALENDAR_SCOPE,
      callback: (resp) => {
        if (resp?.error) {
          reject(new Error(resp.error_description || resp.error || 'Autorização Google cancelada.'));
          return;
        }
        if (!resp?.access_token) {
          reject(new Error('Token de acesso não recebido do Google.'));
          return;
        }
        resolve({
          accessToken: resp.access_token,
          expiresAt: Date.now() + Math.max(60, Number(resp.expires_in || 3500) - 60) * 1000
        });
      }
    });
    tokenClient.requestAccessToken({ prompt: '' });
  });
};

export const revokeGoogleAccessToken = (accessToken) => {
  try {
    if (accessToken && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(accessToken);
    }
  } catch {
    /* ignora */
  }
};

export const fetchGoogleCalendarEvents = async (
  accessToken,
  { daysAhead = 30, fetchImpl = fetch } = {}
) => {
  const now = new Date();
  const timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const timeMax = new Date(now.getTime() + daysAhead * 86400000).toISOString();

  const params = new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '100'
  });

  const res = await fetchImpl(`${CALENDAR_API}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (res.status === 401) {
    throw new Error('Sessão do Google Calendar expirada. Reconecte sua conta.');
  }
  if (!res.ok) {
    throw new Error(`Erro ao ler Google Calendar (HTTP ${res.status}).`);
  }

  const data = await res.json();
  return (data.items || []).map(mapGoogleEventToBastian).filter(Boolean);
};

export const pushEventToGoogleCalendar = async (accessToken, item, { fetchImpl = fetch } = {}) => {
  const body = mapBastianEventToGoogle(item);
  const res = await fetchImpl(CALENDAR_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (res.status === 401) {
    throw new Error('Sessão do Google Calendar expirada. Reconecte sua conta.');
  }
  if (!res.ok) {
    throw new Error(`Erro ao enviar evento ao Google Calendar (HTTP ${res.status}).`);
  }
  return res.json();
};

/**
 * Sincronização bidirecional com deduplicação por data + horário + título normalizado.
 */
export const syncGoogleAndBastian = async ({
  accessToken,
  agendaItems = [],
  addAgendaItem,
  todayISO,
  daysAhead = 30,
  fetchImpl = fetch
}) => {
  const maxISO = addDaysISO(todayISO, daysAhead);
  const googleEvents = await fetchGoogleCalendarEvents(accessToken, { daysAhead, fetchImpl });

  const bastianFingerprints = new Set(
    (agendaItems || []).map((ev) => buildEventFingerprint(ev.title, ev.date, ev.time))
  );
  const googleFingerprints = new Set(
    googleEvents.map((ev) => buildEventFingerprint(ev.title, ev.date, ev.time))
  );

  // 1. Google -> Bastian
  const toImport = googleEvents.filter(
    (ev) => !bastianFingerprints.has(buildEventFingerprint(ev.title, ev.date, ev.time))
  );

  if (toImport.length > 0 && addAgendaItem) {
    await addAgendaItem(
      toImport.map(({ title, date, time, end_time, category }) => ({
        title,
        date,
        time,
        end_time,
        category
      })),
      { skipGoogleSync: true }
    );
  }

  // 2. Bastian -> Google (apenas compromissos futuros não concluídos na janela)
  const toExport = (agendaItems || []).filter((ev) => {
    if (ev.is_completed || !ev.date) return false;
    const d = String(ev.date).slice(0, 10);
    if (d < todayISO || d > maxISO) return false;
    return !googleFingerprints.has(buildEventFingerprint(ev.title, ev.date, ev.time));
  });

  let exported = 0;
  for (const ev of toExport.slice(0, 25)) {
    await pushEventToGoogleCalendar(accessToken, ev, { fetchImpl });
    exported += 1;
  }

  return {
    imported: toImport.length,
    exported,
    totalGoogle: googleEvents.length
  };
};
