// src/services/bastian/webSources.js
import { useStageStore } from '../../store/useStageStore';
import { norm, detectarIntencoesWeb, extrairCidadeDoClima } from './helpers';

const CLIMA_PADRAO = {
  nome: 'Fortaleza, CE',
  latitude: -3.7172,
  longitude: -38.5433,
  timezone: 'America/Fortaleza'
};

const fetchJson = async (url, ms = 6000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

export const buscarCambio = async () => {
  const d = await fetchJson('https://economia.awesomeapi.com.br/last/USD-BRL,EUR-BRL,BTC-BRL');
  if (d?.USDBRL?.bid) {
    const usd = Number(d.USDBRL.bid || 0);
    const usdVar = Number(d.USDBRL.pctChange || 0);
    const eur = Number(d.EURBRL?.bid || 0);
    const eurVar = Number(d.EURBRL?.pctChange || 0);
    const btc = Number(d.BTCBRL?.bid || 0);
    const btcVar = Number(d.BTCBRL?.pctChange || 0);
    const variacao = d.USDBRL?.pctChange !== undefined ? ` (variação de ${d.USDBRL.pctChange}% hoje)` : '';

    return {
      tipo: 'cambio',
      texto: `Cotações comerciais agora: Dólar (USD) a R$ ${usd.toFixed(2)}${variacao}, Euro (EUR) a R$ ${eur.toFixed(2)} e Bitcoin (BTC) a R$ ${btc.toLocaleString('pt-BR')}.`,
      fonte: 'AwesomeAPI Câmbio',
      payload: [
        { codigo: 'USD', nome: 'Dólar (USD)', valor: usd, variacao: usdVar },
        { codigo: 'EUR', nome: 'Euro (EUR)', valor: eur, variacao: eurVar },
        { codigo: 'BTC', nome: 'Bitcoin (BTC)', valor: btc, variacao: btcVar }
      ]
    };
  }

  // Fallback gratuito quando a AwesomeAPI atinge limite de cota (429)
  const er = await fetchJson('https://open.er-api.com/v6/latest/USD');
  const usd = Number(er?.rates?.BRL || 0);
  const eurRate = Number(er?.rates?.EUR || 0);
  if (!usd) return null;

  const eur = eurRate > 0 ? usd / eurRate : 0;
  const payload = [{ codigo: 'USD', nome: 'Dólar (USD)', valor: Number(usd.toFixed(4)) }];
  if (eur > 0) payload.push({ codigo: 'EUR', nome: 'Euro (EUR)', valor: Number(eur.toFixed(4)) });

  return {
    tipo: 'cambio',
    texto: `Cotações comerciais agora: Dólar (USD) a R$ ${usd.toFixed(2)}${eur > 0 ? ` e Euro (EUR) a R$ ${eur.toFixed(2)}` : ''}.`,
    fonte: 'ExchangeRate API',
    payload
  };
};

export const buscarSelic = async () => {
  const s = await fetchJson('https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json');
  if (!s?.[0]?.valor) return null;
  return {
    tipo: 'selic',
    texto: `Taxa Selic Meta atual (Banco Central): ${s[0].valor}% ao ano (data base: ${s[0].data}).`,
    fonte: 'Banco Central do Brasil',
    payload: { valor: s[0].valor, data: s[0].data }
  };
};

const resolverLocalClima = async (consulta) => {
  const cidade = extrairCidadeDoClima(consulta);
  if (!cidade || norm(cidade) === 'fortaleza') return CLIMA_PADRAO;

  const geo = await fetchJson(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cidade)}&count=5&language=pt&format=json`,
    5000
  );

  const resultados = geo?.results;
  if (!Array.isArray(resultados) || resultados.length === 0) return CLIMA_PADRAO;

  // Prioriza cidade brasileira em caso de nomes repetidos
  const escolhido = resultados.find((r) => r.country_code === 'BR') || resultados[0];

  const sufixo =
    escolhido.country_code === 'BR'
      ? escolhido.admin1 || 'Brasil'
      : escolhido.country || escolhido.admin1 || '';

  return {
    nome: sufixo ? `${escolhido.name}, ${sufixo}` : escolhido.name,
    latitude: escolhido.latitude,
    longitude: escolhido.longitude,
    timezone: escolhido.timezone || 'auto'
  };
};

export const buscarClima = async (consulta = '') => {
  const local = await resolverLocalClima(consulta);

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${local.latitude}&longitude=${local.longitude}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation` +
    `&hourly=temperature_2m,precipitation_probability` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=${encodeURIComponent(local.timezone)}&forecast_days=2`;

  const c = await fetchJson(url);
  if (!c) return null;

  const tempAtual = c.current?.temperature_2m;
  const sensacao = c.current?.apparent_temperature;
  const umidade = c.current?.relative_humidity_2m;
  const probChuva = c.daily?.precipitation_probability_max?.[0] ?? 0;
  const max = c.daily?.temperature_2m_max?.[0];
  const min = c.daily?.temperature_2m_min?.[0];

  // Usa o fuso retornado pela própria Open-Meteo para alinhar as próximas 6 horas da cidade consultada
  const tzEfetivo = c.timezone || (local.timezone !== 'auto' ? local.timezone : 'America/Fortaleza');
  let agoraLocal;
  try {
    agoraLocal = new Date()
      .toLocaleString('sv-SE', { timeZone: tzEfetivo })
      .slice(0, 13)
      .replace(' ', 'T');
  } catch {
    agoraLocal = new Date().toISOString().slice(0, 13);
  }

  const times = c.hourly?.time || [];
  const temps = c.hourly?.temperature_2m || [];
  const probs = c.hourly?.precipitation_probability || [];
  const startIdx = Math.max(0, times.findIndex((t) => t >= agoraLocal));
  const previsaoHoraria = times.slice(startIdx, startIdx + 6).map((t, i) => ({
    hora: `${t.slice(11, 13)}h`,
    temp: Math.round(temps[startIdx + i] ?? tempAtual),
    probChuva: probs[startIdx + i] ?? 0
  }));

  return {
    tipo: 'clima',
    texto: `Clima agora em ${local.nome}: ${tempAtual}°C (sensação térmica de ${sensacao}°C, umidade em ${umidade}%). Para hoje: máxima de ${max}°C, mínima de ${min}°C e probabilidade de chuva de ${probChuva}%.`,
    fonte: `Open-Meteo (${local.nome})`,
    payload: {
      cidade: local.nome,
      tempAtual,
      sensacao,
      umidade,
      max,
      min,
      probChuva,
      previsaoHoraria
    }
  };
};

export const buscarNoticias = async (termo) => {
  const queryLimpa = termo
    .replace(/(quais as|me dê|me da|not[ií]cias sobre|not[ií]cias de|hoje|agora|pesquise)/gi, '')
    .trim();
  const rssUrl =
    queryLimpa.length > 2
      ? `https://news.google.com/rss/search?q=${encodeURIComponent(queryLimpa)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`
      : 'https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419';

  const data = await fetchJson(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`, 4000);
  const rawItems = (data?.items || []).slice(0, 6);
  if (rawItems.length === 0) return null;

  const itens = rawItems.map((item) => {
    const partes = String(item.title || '').split(' - ');
    const fonteExtraida = partes.length > 1 ? partes.pop() : item.author || 'Google News';
    const tituloLimpo = partes.join(' - ') || item.title;
    const dataPub = item.pubDate
      ? new Date(item.pubDate.replace(' ', 'T')).toLocaleDateString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit'
        })
      : '';

    return { titulo: tituloLimpo, link: item.link, fonte: fonteExtraida, publicadoEm: dataPub };
  });

  const manchetes = rawItems
    .slice(0, 4)
    .map((item, i) => `${i + 1}. ${item.title}`)
    .join(' | ');
  return {
    tipo: 'noticias',
    texto: `Principais manchetes recentes no Google Notícias: ${manchetes}`,
    fonte: 'Google News BR',
    payload: { itens }
  };
};

export const buscarWikipedia = async (consulta) => {
  const data = await fetchJson(
    `https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(consulta)}&utf8=&format=json&origin=*`
  );
  const snippets = (data?.query?.search || [])
    .slice(0, 2)
    .map((item) => {
      const limpo = item.snippet
        .replace(/<[^>]*>?/gm, '')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&#0?39;/g, "'");
      return `${item.title}: ${limpo}`;
    })
    .join(' | ');
  return snippets ? { tipo: 'wiki', texto: `Dados de referência: ${snippets}`, fonte: 'Wikipedia PT' } : null;
};

// Abre o BastianStage com base nos dados estruturados retornados pelas APIs públicas
export const abrirStageWeb = (consulta, itensEncontrados = []) => {
  const clima = itensEncontrados.find((r) => r.tipo === 'clima')?.payload;
  const cambio = itensEncontrados.find((r) => r.tipo === 'cambio')?.payload;
  const selic = itensEncontrados.find((r) => r.tipo === 'selic')?.payload;
  const noticias = itensEncontrados.find((r) => r.tipo === 'noticias')?.payload;

  const { openStage } = useStageStore.getState();

  if (clima) {
    openStage('clima', clima, `Clima · ${clima.cidade}`);
  } else if (cambio || selic) {
    openStage('mercado', { moedas: cambio || [], selic: selic || null }, 'Cotações & Indicadores');
  } else if (noticias?.itens?.length > 0) {
    openStage('noticias', noticias, `Notícias · ${consulta}`);
  }
};

// Busca apenas as fontes com visualização no Stage (roda em paralelo com buscarNaWebComGemini)
export const buscarFontesVisuais = async (consulta) => {
  const termo = consulta.toLowerCase().trim();
  const { querCambio, querSelic, querClima, querNoticias } = detectarIntencoesWeb(termo);

  const tarefas = [];
  if (querCambio) tarefas.push(buscarCambio());
  if (querSelic) tarefas.push(buscarSelic());
  if (querClima) tarefas.push(buscarClima(consulta));
  if (querNoticias) tarefas.push(buscarNoticias(termo));

  return (await Promise.all(tarefas)).filter(Boolean);
};

export const buscarNaWeb = async (consulta, visuaisJaBuscados = null) => {
  if (!consulta) return { status: 'erro', mensagem: 'Consulta vazia.' };

  const termo = consulta.toLowerCase().trim();
  const dataHoje = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const { especifica } = detectarIntencoesWeb(termo);
  const encontrados = visuaisJaBuscados ? [...visuaisJaBuscados] : await buscarFontesVisuais(consulta);

  if (!especifica) {
    const wiki = await buscarWikipedia(consulta);
    if (wiki) encontrados.push(wiki);
  }

  if (encontrados.length === 0) {
    return {
      status: 'sem_resultados',
      data_consulta: dataHoje,
      mensagem:
        'Nenhuma das fontes consultadas retornou dados para este termo. Diga ao Yuri que não conseguiu confirmar.',
      fontes_consultadas: []
    };
  }

  return {
    status: 'sucesso',
    data_consulta: dataHoje,
    resultado_atualizado: encontrados.map((r) => r.texto).join(' \n '),
    fontes_consultadas: encontrados.map((r) => r.fonte)
  };
};
