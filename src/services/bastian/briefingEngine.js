// src/services/bastian/briefingEngine.js
import { useFinanceStore } from '../../store/useFinanceStore';
import { useAgendaStore } from '../../store/useAgendaStore';
import { useInboxStore } from '../../store/useInboxStore';
import { useFitnessStore } from '../../store/useFitnessStore';
import { useMemoryStore } from '../../store/useMemoryStore';
import { getLocalTodayISO } from '../../store/storeHelpers';
import {
  CATEGORIA_APORTE,
  CATEGORIA_RENDIMENTO,
  CATEGORIA_RESGATE,
  normalizeDateISO
} from '../../utils/financeUtils';
import { buscarCambio, buscarClima, buscarSelic } from './webSources';
import { norm, textoFinanca } from './helpers';

const SEVERITY_ORDER = { critico: 0, atencao: 1, info: 2, positivo: 3 };

const toBRL = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);

const getPreviousMonthPrefix = (todayISO) => {
  const [y, m] = String(todayISO).split('-').map(Number);
  if (!y || !m) return '';
  const prev = new Date(y, m - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
};

const daysAgoISO = (todayISO, days) => {
  const [y, m, d] = String(todayISO).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

const logDateISO = (log) => {
  const raw = log?.date || log?.created_at;
  if (!raw) return '';
  return String(raw).slice(0, 10);
};

/**
 * Sugere a próxima ficha de treino alternando a partir do último treino registrado.
 */
export const sugerirProximaFicha = (fichasTreino = [], healthLogs = []) => {
  if (!Array.isArray(fichasTreino) || fichasTreino.length === 0) return null;
  const ultimoTreino = (healthLogs || []).find((l) => l.type === 'treino');
  if (!ultimoTreino?.title) return fichasTreino[0];

  const tituloNorm = norm(ultimoTreino.title);
  const idx = fichasTreino.findIndex((f) => tituloNorm.includes(norm(f.title)));
  if (idx === -1) return fichasTreino[0];
  return fichasTreino[(idx + 1) % fichasTreino.length];
};

/**
 * Analisa finanças, agenda, inbox e saúde/sono em conjunto para gerar
 * alertas e recomendações proativas estilo J.A.R.V.I.S.
 */
export const gerarInsightsCruzados = ({
  transactions = [],
  agendaItems = [],
  inboxTasks = [],
  healthLogs = [],
  fichasTreino = [],
  todayISO = getLocalTodayISO()
} = {}) => {
  const insights = [];
  const mesAtual = todayISO.slice(0, 7);
  const mesAnterior = getPreviousMonthPrefix(todayISO);

  // 1. Contas atrasadas e vencendo hoje
  const despesasPendentes = transactions.filter(
    (t) => t.type === 'despesa' && (t.status || 'pago') === 'pendente'
  );
  const atrasadas = despesasPendentes.filter((t) => {
    const d = t.date ? normalizeDateISO(t.date) : '';
    return d && d < todayISO;
  });
  const vencendoHoje = despesasPendentes.filter((t) => {
    const d = t.date ? normalizeDateISO(t.date) : '';
    return d === todayISO;
  });

  if (atrasadas.length > 0) {
    const total = atrasadas.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    insights.push({
      id: 'contas-atrasadas',
      severidade: 'critico',
      area: 'financas',
      titulo: `${atrasadas.length} ${atrasadas.length === 1 ? 'conta atrasada' : 'contas atrasadas'}`,
      detalhe: `Total pendente vencido de ${toBRL(total)} (${textoFinanca(atrasadas[0])}${atrasadas.length > 1 ? ` +${atrasadas.length - 1}` : ''}).`
    });
  }

  if (vencendoHoje.length > 0) {
    const total = vencendoHoje.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    insights.push({
      id: 'contas-hoje',
      severidade: 'atencao',
      area: 'financas',
      titulo: `${vencendoHoje.length} ${vencendoHoje.length === 1 ? 'conta vence hoje' : 'contas vencem hoje'}`,
      detalhe: `Soma de ${toBRL(total)} prevista para hoje (${vencendoHoje.map(textoFinanca).slice(0, 2).join(', ')}).`
    });
  }

  // 2. Comparativo de gastos por categoria (mês atual vs. mês anterior)
  const gastosMesAtual = {};
  const gastosMesAnterior = {};

  transactions.forEach((t) => {
    if (t.type !== 'despesa' || (t.status || 'pago') !== 'pago' || t.category === CATEGORIA_APORTE) return;
    const d = t.date ? normalizeDateISO(t.date) : '';
    const val = Number(t.amount) || 0;
    const cat = t.category || 'Outros';
    if (d.startsWith(mesAtual)) gastosMesAtual[cat] = (gastosMesAtual[cat] || 0) + val;
    else if (mesAnterior && d.startsWith(mesAnterior)) gastosMesAnterior[cat] = (gastosMesAnterior[cat] || 0) + val;
  });

  let maiorAlta = null;
  Object.entries(gastosMesAtual).forEach(([cat, atual]) => {
    const anterior = gastosMesAnterior[cat] || 0;
    if (anterior >= 100 && atual - anterior >= 100) {
      const pct = Math.round(((atual - anterior) / anterior) * 100);
      if (pct >= 25 && (!maiorAlta || pct > maiorAlta.pct)) {
        maiorAlta = { cat, atual, anterior, pct };
      }
    }
  });

  if (maiorAlta) {
    insights.push({
      id: 'alta-categoria-gasto',
      severidade: 'atencao',
      area: 'financas',
      titulo: `Gastos em ${maiorAlta.cat} subiram ${maiorAlta.pct}%`,
      detalhe: `${toBRL(maiorAlta.atual)} neste mês contra ${toBRL(maiorAlta.anterior)} no mês passado.`
    });
  }

  // 3. Cruzamento Sono × Treino (últimos 7 dias)
  const limite7d = daysAgoISO(todayISO, 7);
  const sonosRecentes = healthLogs
    .filter((l) => l.type === 'sono' && logDateISO(l) >= limite7d)
    .slice(0, 7);
  const treinosRecentes = healthLogs.filter((l) => l.type === 'treino' && logDateISO(l) >= limite7d);
  const ultimoTreino = healthLogs.find((l) => l.type === 'treino');
  const proximaFicha = sugerirProximaFicha(fichasTreino, healthLogs);

  const mediaSono =
    sonosRecentes.length >= 2
      ? Number((sonosRecentes.reduce((acc, s) => acc + (Number(s.value) || 0), 0) / sonosRecentes.length).toFixed(1))
      : null;

  if (mediaSono !== null && mediaSono < 6.5) {
    insights.push({
      id: 'sono-vs-treino',
      severidade: 'atencao',
      area: 'cruzado',
      titulo: `Recuperação em alerta (média ${mediaSono}h de sono)`,
      detalhe:
        treinosRecentes.length >= 4
          ? `Você já fez ${treinosRecentes.length} treinos na semana com sono abaixo da meta — vale reduzir a intensidade hoje.`
          : 'Média recente abaixo de 6,5h. Priorize hidratação, pausas curtas e dormir mais cedo hoje.'
    });
  } else if (mediaSono !== null && mediaSono >= 7.5 && (!ultimoTreino || logDateISO(ultimoTreino) <= daysAgoISO(todayISO, 2))) {
    insights.push({
      id: 'energia-pronta-treino',
      severidade: 'positivo',
      area: 'cruzado',
      titulo: `Sono em dia (${mediaSono}h) — janela ótima para treinar`,
      detalhe: proximaFicha
        ? `Sugestão de hoje: ${proximaFicha.title}.`
        : 'Sua recuperação está alta e faz mais de 2 dias desde o último treino.'
    });
  }

  // 4. Humor recente
  const humoresRecentes = healthLogs.filter((l) => l.type === 'humor').slice(0, 5);
  if (humoresRecentes.length >= 3) {
    const mediaHumor = Number(
      (humoresRecentes.reduce((acc, h) => acc + (Number(h.value) || 0), 0) / humoresRecentes.length).toFixed(1)
    );
    if (mediaHumor <= 2.5) {
      insights.push({
        id: 'humor-baixo',
        severidade: 'atencao',
        area: 'saude',
        titulo: `Nível mental em queda (${mediaHumor}/5)`,
        detalhe: 'Os últimos check-ins indicam sobrecarga. Use o exercício de respiração guiada ou reduza tarefas não urgentes hoje.'
      });
    }
  }

  // 5. Agenda do dia & tarefas atrasadas no Inbox
  const eventosHoje = agendaItems.filter((e) => !e.is_completed && e.date === todayISO);
  const tarefasAtrasadas = inboxTasks.filter((t) => !t.completed && t.date && t.date < todayISO);

  if (tarefasAtrasadas.length > 0) {
    insights.push({
      id: 'inbox-atrasadas',
      severidade: 'atencao',
      area: 'agenda',
      titulo: `${tarefasAtrasadas.length} ${tarefasAtrasadas.length === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'} no Inbox`,
      detalhe: `Mais antiga: "${tarefasAtrasadas[0].title}". Que tal reagendar ou concluir agora?`
    });
  }

  if (eventosHoje.length >= 4) {
    insights.push({
      id: 'dia-cheio',
      severidade: 'info',
      area: 'agenda',
      titulo: `Dia intenso: ${eventosHoje.length} compromissos hoje`,
      detalhe: 'Considere ativar blocos de Pomodoro entre compromissos para proteger o foco profundo.'
    });
  }

  return insights.sort((a, b) => (SEVERITY_ORDER[a.severidade] ?? 9) - (SEVERITY_ORDER[b.severidade] ?? 9)).slice(0, 6);
};

const obterSaudacao = (hora = new Date().getHours()) => {
  if (hora >= 5 && hora < 12) return 'Bom dia';
  if (hora >= 12 && hora < 18) return 'Boa tarde';
  return 'Boa noite';
};

/**
 * Monta o Briefing Executivo completo do dia (dados internos + clima + mercado + insights cruzados).
 */
export const montarBriefingDoDia = async ({ incluirWeb = true, cidade = '' } = {}) => {
  const todayISO = getLocalTodayISO();
  const mesAtual = todayISO.slice(0, 7);
  const agora = new Date();

  const { transactions, balance, investedBalance } = useFinanceStore.getState();
  const { agendaItems } = useAgendaStore.getState();
  const { inboxTasks } = useInboxStore.getState();
  const { healthLogs, fichasTreino } = useFitnessStore.getState();
  const { memories } = useMemoryStore.getState();

  let clima = null;
  let mercado = { dolar: null, selic: null };

  if (incluirWeb) {
    const [climaRes, cambioRes, selicRes] = await Promise.allSettled([
      buscarClima(cidade),
      buscarCambio(),
      buscarSelic()
    ]);

    if (climaRes.status === 'fulfilled' && climaRes.value?.payload) {
      clima = climaRes.value.payload;
    }
    if (cambioRes.status === 'fulfilled' && Array.isArray(cambioRes.value?.payload)) {
      mercado.dolar = cambioRes.value.payload.find((m) => m.codigo === 'USD') || null;
    }
    if (selicRes.status === 'fulfilled' && selicRes.value?.payload) {
      mercado.selic = selicRes.value.payload;
    }
  }

  // Agenda de hoje ordenada por horário
  const compromissosHoje = agendaItems
    .filter((e) => !e.is_completed && e.date === todayISO)
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'))
    .map((e) => ({ id: e.id, titulo: e.title, hora: e.time || 'Dia todo', categoria: e.category || 'evento' }));

  const tarefasPrioritarias = inboxTasks
    .filter((t) => !t.completed && (!t.date || t.date <= todayISO))
    .slice(0, 6)
    .map((t) => ({ id: t.id, titulo: t.title, atrasada: Boolean(t.date && t.date < todayISO) }));

  // Finanças resumidas
  let aPagarMes = 0;
  let aReceberMes = 0;
  const pendenciasHojeOuAtrasadas = [];

  transactions.forEach((t) => {
    const d = t.date ? normalizeDateISO(t.date) : '';
    const isPendente = (t.status || 'pago') === 'pendente';
    const val = Number(t.amount) || 0;

    if (isPendente && d.startsWith(mesAtual)) {
      if (t.type === 'despesa') aPagarMes += val;
      else if (t.type === 'receita' && t.category !== CATEGORIA_RENDIMENTO && t.category !== CATEGORIA_RESGATE) {
        aReceberMes += val;
      }
    }

    if (isPendente && t.type === 'despesa' && d && d <= todayISO) {
      pendenciasHojeOuAtrasadas.push({
        id: t.id,
        descricao: textoFinanca(t),
        valor: val,
        vencimento: d,
        atrasada: d < todayISO
      });
    }
  });

  // Saúde & treino
  const ultimoSono = healthLogs.find((l) => l.type === 'sono') || null;
  const ultimoHumor = healthLogs.find((l) => l.type === 'humor') || null;
  const limite7d = daysAgoISO(todayISO, 7);
  const sonos7d = healthLogs.filter((l) => l.type === 'sono' && logDateISO(l) >= limite7d);
  const mediaSono7d =
    sonos7d.length > 0
      ? Number((sonos7d.reduce((acc, s) => acc + (Number(s.value) || 0), 0) / sonos7d.length).toFixed(1))
      : null;
  const treinosSemana = healthLogs.filter((l) => l.type === 'treino' && logDateISO(l) >= limite7d).length;
  const proximaFicha = sugerirProximaFicha(fichasTreino, healthLogs);

  const insights = gerarInsightsCruzados({
    transactions,
    agendaItems,
    inboxTasks,
    healthLogs,
    fichasTreino,
    todayISO
  });

  const dataFormatada = agora.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long'
  });

  return {
    saudacao: obterSaudacao(agora.getHours()),
    data_iso: todayISO,
    data_formatada: dataFormatada,
    gerado_em: agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    clima,
    mercado,
    agenda_hoje: compromissosHoje,
    tarefas_prioritarias: tarefasPrioritarias,
    financas: {
      saldo_atual: Number((Number(balance) || 0).toFixed(2)),
      total_investido: Number((Number(investedBalance) || 0).toFixed(2)),
      saldo_projetado: Number(((Number(balance) || 0) + aReceberMes - aPagarMes).toFixed(2)),
      pendencias_criticas: pendenciasHojeOuAtrasadas.slice(0, 5)
    },
    saude: {
      ultimo_sono_horas: ultimoSono ? Number(ultimoSono.value) : null,
      media_sono_7d: mediaSono7d,
      ultimo_humor_nota: ultimoHumor ? Number(ultimoHumor.value) : null,
      treinos_ultimos_7d: treinosSemana,
      proxima_ficha: proximaFicha ? { id: proximaFicha.id, titulo: proximaFicha.title } : null
    },
    insights_cruzados: insights,
    memorias_ativas: (memories || []).slice(0, 5).map((m) => ({ categoria: m.category, fato: m.content }))
  };
};
