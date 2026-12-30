import { describe, it, expect, vi } from 'vitest';
import {
  buildEventFingerprint,
  buildGoogleCalendarTemplateUrl,
  agendaItemsToICS,
  mapGoogleEventToBastian,
  mapBastianEventToGoogle,
  syncGoogleAndBastian
} from '../googleCalendarService';

describe('Jarvis 6 — googleCalendarService & .ics', () => {
  it('gera fingerprint consistente ignorando acentos e caixa', () => {
    expect(buildEventFingerprint('Reunião Orientador', '2026-06-15', '14:30:00')).toBe(
      buildEventFingerprint('  reuniao orientador ', '2026-06-15', '14:30')
    );
    expect(buildEventFingerprint('Feriado', '2026-06-15', null)).toBe('2026-06-15|allday|feriado');
  });

  it('gera link de 1 clique do Google Calendar para eventos com hora e dia inteiro', () => {
    const timed = buildGoogleCalendarTemplateUrl({
      title: 'Aula Econometria',
      date: '2026-06-15',
      time: '14:00',
      end_time: '16:00'
    });
    expect(timed).toContain('https://calendar.google.com/calendar/render?');
    expect(timed).toContain('action=TEMPLATE');
    expect(timed).toContain('text=Aula+Econometria');
    expect(timed).toContain('dates=20260615T140000%2F20260615T160000');

    const allDay = buildGoogleCalendarTemplateUrl({
      title: 'Entrega Dissertação',
      date: '2026-06-20'
    });
    expect(allDay).toContain('dates=20260620%2F20260621');
  });

  it('gera arquivo .ics válido (RFC 5545) com eventos com horário e dia inteiro', () => {
    const ics = agendaItemsToICS([
      { id: '1', title: 'Reunião, Projeto; A', date: '2026-06-15', time: '09:30', category: 'reuniao' },
      { id: '2', title: 'Dia Livre', date: '2026-06-16', time: null }
    ]);

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).toContain('DTSTART;TZID=America/Fortaleza:20260615T093000');
    expect(ics).toContain('DTEND;TZID=America/Fortaleza:20260615T103000');
    expect(ics).toContain('SUMMARY:Reunião\\, Projeto\\; A');
    expect(ics).toContain('DTSTART;VALUE=DATE:20260616');
    expect(ics).toContain('DTEND;VALUE=DATE:20260617');
  });

  it('mapeia eventos entre Google Calendar API v3 e formato Bastian', () => {
    const mapped = mapGoogleEventToBastian({
      id: 'g-1',
      summary: 'Dentista',
      start: { dateTime: '2026-06-15T15:00:00-03:00' },
      end: { dateTime: '2026-06-15T16:00:00-03:00' }
    });
    expect(mapped).toEqual({
      title: 'Dentista',
      date: '2026-06-15',
      time: '15:00',
      end_time: '16:00',
      category: 'evento',
      googleId: 'g-1'
    });

    const gBody = mapBastianEventToGoogle({ title: 'Treino', date: '2026-06-15', time: '18:00' });
    expect(gBody.summary).toBe('Treino');
    expect(gBody.start.dateTime).toBe('2026-06-15T18:00:00-03:00');
    expect(gBody.end.dateTime).toBe('2026-06-15T19:00:00-03:00');
  });

  it('executa sincronização bidirecional sem criar duplicatas', async () => {
    const posted = [];
    const mockFetch = vi.fn(async (url, opts) => {
      if (!opts?.method || opts.method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              // Já existe no Bastian (não deve duplicar)
              {
                id: 'g1',
                summary: 'Reunião CAEN',
                start: { dateTime: '2026-06-16T10:00:00-03:00' },
                end: { dateTime: '2026-06-16T11:00:00-03:00' }
              },
              // Novo evento vindo do Google (deve importar)
              {
                id: 'g2',
                summary: 'Consulta Médica',
                start: { dateTime: '2026-06-18T14:00:00-03:00' },
                end: { dateTime: '2026-06-18T15:00:00-03:00' }
              }
            ]
          })
        };
      }
      posted.push(JSON.parse(opts.body));
      return { ok: true, status: 200, json: async () => ({ id: 'created' }) };
    });

    const importedCalls = [];
    const addAgendaItem = vi.fn(async (items, options) => {
      importedCalls.push({ items, options });
      return items;
    });

    const res = await syncGoogleAndBastian({
      accessToken: 'fake-token',
      todayISO: '2026-06-15',
      agendaItems: [
        { id: 'b1', title: 'Reunião CAEN', date: '2026-06-16', time: '10:00', is_completed: false },
        { id: 'b2', title: 'Treino Casa', date: '2026-06-17', time: '18:00', is_completed: false }
      ],
      addAgendaItem,
      fetchImpl: mockFetch
    });

    expect(res).toEqual({ imported: 1, exported: 1, totalGoogle: 2 });
    expect(importedCalls[0].items).toHaveLength(1);
    expect(importedCalls[0].items[0].title).toBe('Consulta Médica');
    expect(importedCalls[0].options).toEqual({ skipGoogleSync: true });
    expect(posted).toHaveLength(1);
    expect(posted[0].summary).toBe('Treino Casa');
  });
});
