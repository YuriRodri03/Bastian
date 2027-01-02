// api/cron.js
import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// Retorna data (YYYY-MM-DD), hora (0-23), minuto (0-59) e HH:MM no fuso de Fortaleza
export const getAgoraFortaleza = (offsetMinutos = 0, nowMs = Date.now()) => {
  const alvo = new Date(nowMs + offsetMinutos * 60000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Fortaleza',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(alvo);

  const get = (type) => parts.find((p) => p.type === type)?.value || '00';
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));

  return {
    dataISO: `${get('year')}-${get('month')}-${get('day')}`,
    hora: hour,
    minuto: minute,
    hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  };
};

// Compatível com o pushService.js atual (coluna JSON `subscription`) e com colunas legadas
export const extrairPushSubscription = (row) => {
  if (row?.subscription?.endpoint && row?.subscription?.keys?.p256dh && row?.subscription?.keys?.auth) {
    return row.subscription;
  }
  if (row?.endpoint && row?.p256dh_key && row?.auth_key) {
    return {
      endpoint: row.endpoint,
      keys: { p256dh: row.p256dh_key, auth: row.auth_key }
    };
  }
  return null;
};

// Com tabela cron_dispatches, tolera até 45 min de jitter do GitHub Actions sem duplicar.
// Sem a tabela (fallback), mantém a janela estreita de 15 min.
export const janelaResumoAtiva = (agora, horaAlvo, temDeduplicacao = true) =>
  agora.hora === horaAlvo && agora.minuto < (temDeduplicacao ? 45 : 15);

// 404/410 = inscrição expirada/cancelada; 403 = chave VAPID ou canal WNS/FCM inválido para este aparelho.
// Remover a linha morta evita falhas repetidas a cada 15 min (aparelhos ativos se re-registram ao abrir o app).
export const isPermanentPushSubscriptionError = (statusCode) =>
  statusCode === 404 || statusCode === 410 || statusCode === 403;

const extractHostSafe = (endpoint) => {
  try {
    return new URL(endpoint).host;
  } catch {
    return 'desconhecido';
  }
};

const isMissingSchemaError = (err) => {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return (
    code === '42703' || // undefined_column
    code === '42P01' || // undefined_table
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    /notified_at|cron_dispatches/i.test(msg)
  );
};

// Tenta registrar o disparo único na tabela cron_dispatches.
// Retorna 'claimed' (pode enviar), 'duplicate' (já enviado hoje) ou 'unavailable' (migration pendente).
const reivindicarDisparo = async (supabase, userId, dispatchKey) => {
  const { error } = await supabase
    .from('cron_dispatches')
    .insert({ user_id: userId, dispatch_key: dispatchKey });

  if (!error) return 'claimed';
  if (String(error.code) === '23505') return 'duplicate';
  if (isMissingSchemaError(error)) return 'unavailable';

  console.error('[Bastian Cron] Erro ao registrar cron_dispatches:', error.code, error.message);
  return 'unavailable';
};

const buscarEventosProximos = async (supabase, agora, em30Min, filtrarNotifiedAt) => {
  const mesmoDia = em30Min.dataISO === agora.dataISO;

  const aplicarFiltro = (query) => (filtrarNotifiedAt ? query.is('notified_at', null) : query);

  if (mesmoDia) {
    const query = aplicarFiltro(
      supabase
        .from('agenda_items')
        .select('*')
        .eq('date', agora.dataISO)
        .gte('time', agora.hhmm)
        .lte('time', em30Min.hhmm)
        .eq('is_completed', false)
    );
    const { data, error } = await query;
    return { data: data || [], error };
  }

  const [hojeFim, amanhaInicio] = await Promise.all([
    aplicarFiltro(
      supabase
        .from('agenda_items')
        .select('*')
        .eq('date', agora.dataISO)
        .gte('time', agora.hhmm)
        .eq('is_completed', false)
    ),
    aplicarFiltro(
      supabase
        .from('agenda_items')
        .select('*')
        .eq('date', em30Min.dataISO)
        .lte('time', em30Min.hhmm)
        .eq('is_completed', false)
    )
  ]);

  return {
    data: [...(hojeFim.data || []), ...(amanhaInicio.data || [])],
    error: hojeFim.error || amanhaInicio.error
  };
};

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Acesso Negado' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const vapidPublic = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;

  if (!supabaseUrl || !serviceKey || !vapidPublic || !vapidPrivate) {
    return res.status(500).json({ error: 'Variáveis de ambiente ausentes no servidor.' });
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:yurirodriguesp.lc10@gmail.com',
    vapidPublic,
    vapidPrivate
  );

  const agora = getAgoraFortaleza(0);
  const em30Min = getAgoraFortaleza(30);

  let enviados = 0;
  let removidos = 0;
  let ignoradosDuplicados = 0;

  const dispararParaAparelhos = async (aparelhos, payloadObj) => {
    const payload = JSON.stringify(payloadObj);
    let entreguesNesteDisparo = 0;

    await Promise.all(
      aparelhos.map(async (row) => {
        const pushSub = extrairPushSubscription(row);
        if (!pushSub) return;

        try {
          await webpush.sendNotification(pushSub, payload);
          enviados += 1;
          entreguesNesteDisparo += 1;
        } catch (err) {
          if (isPermanentPushSubscriptionError(err.statusCode)) {
            const endpointAlvo = row.endpoint || pushSub.endpoint;
            if (row.id) {
              await supabase.from('push_subscriptions').delete().eq('id', row.id);
            } else if (endpointAlvo) {
              await supabase
                .from('push_subscriptions')
                .delete()
                .eq('user_id', row.user_id)
                .eq('endpoint', endpointAlvo);
            }
            removidos += 1;
            console.warn(
              `[Bastian Cron] Inscrição push inválida (${err.statusCode}) removida [${extractHostSafe(endpointAlvo)}].`
            );
          } else {
            console.error('[Bastian Cron] Erro transitório ao enviar push:', err.statusCode, err.message);
          }
        }
      })
    );

    return entreguesNesteDisparo;
  };

  try {
    // 1. Puxa todos os aparelhos registrados e agrupa por usuário (evita consultas repetidas por aparelho)
    const { data: inscricoes, error: subErr } = await supabase.from('push_subscriptions').select('*');

    if (subErr) throw subErr;
    if (!inscricoes || inscricoes.length === 0) {
      return res.status(200).json({ status: 'Nenhum aparelho registrado.' });
    }

    const porUsuario = new Map();
    inscricoes.forEach((row) => {
      if (!porUsuario.has(row.user_id)) porUsuario.set(row.user_id, []);
      porUsuario.get(row.user_id).push(row);
    });

    // 2. Resumo Matinal (07h Fortaleza — janela de 45 min protegida por cron_dispatches)
    if (janelaResumoAtiva(agora, 7, true)) {
      for (const [userId, aparelhos] of porUsuario.entries()) {
        const claim = await reivindicarDisparo(supabase, userId, `morning-${agora.dataISO}`);
        if (claim === 'duplicate') {
          ignoradosDuplicados += 1;
          continue;
        }
        if (claim === 'unavailable' && !janelaResumoAtiva(agora, 7, false)) continue;

        const [tarefasRes, contasRes, agendaHojeRes] = await Promise.all([
          supabase
            .from('inbox_tasks')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', userId)
            .lte('date', agora.dataISO)
            .eq('completed', false),
          supabase
            .from('transactions')
            .select('amount, date')
            .eq('user_id', userId)
            .eq('type', 'despesa')
            .eq('status', 'pendente')
            .lte('date', agora.dataISO),
          supabase
            .from('agenda_items')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', userId)
            .eq('date', agora.dataISO)
            .eq('is_completed', false)
        ]);

        const tarefasCount = tarefasRes.count || 0;
        const agendaCount = agendaHojeRes.count || 0;
        const contas = contasRes.data || [];
        const totalContas = contas.reduce((acc, c) => acc + Number(c.amount || 0), 0);

        const partes = [`${tarefasCount} tarefa(s) no Inbox`, `${agendaCount} compromisso(s) hoje`];
        if (contas.length > 0) {
          partes.push(`${contas.length} conta(s) pendente(s) (${BRL.format(totalContas)})`);
        }

        await dispararParaAparelhos(aparelhos, {
          titulo: 'Bom dia, senhor',
          corpo: `Resumo do dia: ${partes.join(' • ')}.`,
          tag: `resumo-matinal-${agora.dataISO}`,
          url: contas.length > 0 ? '/financeiro' : '/agenda'
        });
      }
    }

    // 3. Fechamento Noturno (18h Fortaleza — janela de 45 min protegida por cron_dispatches)
    if (janelaResumoAtiva(agora, 18, true)) {
      for (const [userId, aparelhos] of porUsuario.entries()) {
        const claim = await reivindicarDisparo(supabase, userId, `evening-${agora.dataISO}`);
        if (claim === 'duplicate') {
          ignoradosDuplicados += 1;
          continue;
        }
        if (claim === 'unavailable' && !janelaResumoAtiva(agora, 18, false)) continue;

        const { data: contasHoje } = await supabase
          .from('transactions')
          .select('amount')
          .eq('user_id', userId)
          .eq('type', 'despesa')
          .eq('status', 'pendente')
          .lte('date', agora.dataISO);

        const pendencias = contasHoje || [];
        const corpo =
          pendencias.length > 0
            ? `O expediente encerrou. Ainda há ${pendencias.length} conta(s) pendente(s) (${BRL.format(
                pendencias.reduce((acc, c) => acc + Number(c.amount || 0), 0)
              )}) para revisar.`
            : 'O expediente principal encerrou. Não se esqueça de checar seu fluxo de caixa de hoje.';

        await dispararParaAparelhos(aparelhos, {
          titulo: 'Fechamento do Dia',
          corpo,
          tag: `fechamento-dia-${agora.dataISO}`,
          url: '/financeiro'
        });
      }
    }

    // 4. Verificação de Eventos nos próximos 30 minutos (com deduplicação via notified_at)
    let suportaNotifiedAt = true;
    let { data: eventosProximos, error: eventosErr } = await buscarEventosProximos(supabase, agora, em30Min, true);

    if (eventosErr && isMissingSchemaError(eventosErr)) {
      suportaNotifiedAt = false;
      console.warn('[Bastian Cron] Coluna agenda_items.notified_at ausente; rodando sem marcação persistente.');
      ({ data: eventosProximos, error: eventosErr } = await buscarEventosProximos(supabase, agora, em30Min, false));
    }
    if (eventosErr) throw eventosErr;

    const eventosNotificadosIds = [];
    for (const evento of eventosProximos) {
      const aparelhosDoUsuario = porUsuario.get(evento.user_id) || [];
      if (aparelhosDoUsuario.length === 0) continue;

      const entregues = await dispararParaAparelhos(aparelhosDoUsuario, {
        titulo: 'Compromisso Iminente',
        corpo: `${evento.title} começará às ${String(evento.time || '').substring(0, 5)}.`,
        tag: `evento-${evento.id}`,
        url: '/agenda'
      });

      if (entregues > 0 && suportaNotifiedAt) {
        eventosNotificadosIds.push(evento.id);
      }
    }

    if (eventosNotificadosIds.length > 0) {
      await supabase
        .from('agenda_items')
        .update({ notified_at: new Date().toISOString() })
        .in('id', eventosNotificadosIds);
    }

    // 5. Limpeza oportunista de registros antigos de cron_dispatches (> 7 dias)
    if (agora.hora === 3 && agora.minuto < 15) {
      const seteDiasAtras = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      await supabase.from('cron_dispatches').delete().lt('dispatched_at', seteDiasAtras);
    }

    return res.status(200).json({
      status: 'Ronda de Notificações concluída.',
      horarioFortaleza: `${agora.dataISO} ${agora.hhmm}`,
      enviados,
      removidos,
      ignoradosDuplicados,
      deduplicacaoAtiva: suportaNotifiedAt
    });
  } catch (error) {
    console.error('[Bastian Cron] Erro geral:', error);
    return res.status(500).json({ error: error.message });
  }
}