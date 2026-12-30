// api/cron.js
import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// Retorna data (YYYY-MM-DD), hora (0-23), minuto (0-59) e HH:MM no fuso de Fortaleza
const getAgoraFortaleza = (offsetMinutos = 0) => {
  const alvo = new Date(Date.now() + offsetMinutos * 60000);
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
const extrairPushSubscription = (row) => {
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

  const dispararParaAparelhos = async (aparelhos, payloadObj) => {
    const payload = JSON.stringify(payloadObj);

    await Promise.all(
      aparelhos.map(async (row) => {
        const pushSub = extrairPushSubscription(row);
        if (!pushSub) return;

        try {
          await webpush.sendNotification(pushSub, payload);
          enviados += 1;
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) {
            await supabase
              .from('push_subscriptions')
              .delete()
              .eq('user_id', row.user_id)
              .eq('endpoint', row.endpoint);
            removidos += 1;
          } else {
            console.error('[Bastian Cron] Erro ao enviar push:', err.statusCode, err.message);
          }
        }
      })
    );
  };

  try {
    // 1. Puxa todos os aparelhos registrados e agrupa por usuário (evita consultas repetidas por aparelho)
    const { data: inscricoes, error: subErr } = await supabase
      .from('push_subscriptions')
      .select('*');

    if (subErr) throw subErr;
    if (!inscricoes || inscricoes.length === 0) {
      return res.status(200).json({ status: 'Nenhum aparelho registrado.' });
    }

    const porUsuario = new Map();
    inscricoes.forEach((row) => {
      if (!porUsuario.has(row.user_id)) porUsuario.set(row.user_id, []);
      porUsuario.get(row.user_id).push(row);
    });

    // Janela dos primeiros 15 min da hora evita repetir o briefing se o cron rodar a cada 15/30 min
    const janelaResumo = agora.minuto < 15;

    // 2. Resumo Matinal (07h)
    if (agora.hora === 7 && janelaResumo) {
      for (const [userId, aparelhos] of porUsuario.entries()) {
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

    // 3. Fechamento Noturno (18h)
    if (agora.hora === 18 && janelaResumo) {
      for (const [userId, aparelhos] of porUsuario.entries()) {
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

    // 4. Verificação de Eventos nos próximos 30 minutos (trata virada de meia-noite)
    const mesmoDia = em30Min.dataISO === agora.dataISO;
    let eventosProximos = [];

    if (mesmoDia) {
      const { data } = await supabase
        .from('agenda_items')
        .select('*')
        .eq('date', agora.dataISO)
        .gte('time', agora.hhmm)
        .lte('time', em30Min.hhmm)
        .eq('is_completed', false);
      eventosProximos = data || [];
    } else {
      const [hojeFim, amanhaInicio] = await Promise.all([
        supabase
          .from('agenda_items')
          .select('*')
          .eq('date', agora.dataISO)
          .gte('time', agora.hhmm)
          .eq('is_completed', false),
        supabase
          .from('agenda_items')
          .select('*')
          .eq('date', em30Min.dataISO)
          .lte('time', em30Min.hhmm)
          .eq('is_completed', false)
      ]);
      eventosProximos = [...(hojeFim.data || []), ...(amanhaInicio.data || [])];
    }

    for (const evento of eventosProximos) {
      const aparelhosDoUsuario = porUsuario.get(evento.user_id) || [];
      if (aparelhosDoUsuario.length === 0) continue;

      await dispararParaAparelhos(aparelhosDoUsuario, {
        titulo: 'Compromisso Iminente',
        corpo: `${evento.title} começará às ${String(evento.time || '').substring(0, 5)}.`,
        tag: `evento-${evento.id}`,
        url: '/agenda'
      });
    }

    return res.status(200).json({
      status: 'Ronda de Notificações concluída.',
      horarioFortaleza: `${agora.dataISO} ${agora.hhmm}`,
      enviados,
      removidos
    });
  } catch (error) {
    console.error('[Bastian Cron] Erro geral:', error);
    return res.status(500).json({ error: error.message });
  }
}