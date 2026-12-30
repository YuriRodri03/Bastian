// src/services/bastian/helpers.js
import {
  CATEGORIAS_RECEITA,
  CATEGORIAS_DESPESA,
  CATEGORIA_APORTE,
  CATEGORIA_RENDIMENTO,
  CATEGORIA_RESGATE,
  normalizeDateISO,
  parseFaturaDescription
} from '../../utils/financeUtils';

// Sem acento, minúsculo: "Finanças" == "financas"
export const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

// Aceita 20, "20.5", "R$ 1.234,56"; devolve 0 se não der para entender
export const parseValor = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v === null || v === undefined) return 0;
  const s = String(v).replace(/[^\d,.-]/g, '');
  const n = parseFloat(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? n : 0;
};

// A IA pode mandar "amanhã" ou "31/12": só deixa passar o que vira AAAA-MM-DD
export const normalizarData = (valor, fallback) => {
  if (!valor) return fallback;
  const iso = normalizeDateISO(String(valor));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(new Date(`${iso}T00:00:00`).getTime())) {
    throw new Error(`Data inválida "${valor}". Use o formato AAAA-MM-DD.`);
  }
  return iso;
};

// Remove marcações de markdown sem destruir hífens e underscores do texto ("guarda-roupa")
export const limparMarkdown = (texto) => {
  if (!texto) return '';
  return texto
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/^\s*[#>]+\s*/gm, '')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/\*/g, '')
    .trim();
};

export const textoFinanca = (t) => parseFaturaDescription(t.description, t.category).mainTitle;
export const textoTitulo = (i) => i.title || '';

// Encontra UM registro por id ou nome. Nunca "chuta": se não achar ou houver ambiguidade,
// lança erro para a IA perguntar ao usuário.
export const resolverRegistro = (lista, idOuTexto, getTexto, rotulo = 'registro') => {
  if (idOuTexto === undefined || idOuTexto === null || norm(idOuTexto) === '') {
    throw new Error(`Informe qual ${rotulo}.`);
  }
  const porId = lista.find((i) => String(i.id) === String(idOuTexto));
  if (porId) return porId;

  const alvo = norm(idOuTexto);
  const exatos = lista.filter((i) => norm(getTexto(i)) === alvo);
  if (exatos.length === 1) return exatos[0];

  const candidatos = exatos.length > 1 ? exatos : lista.filter((i) => norm(getTexto(i)).includes(alvo));
  if (candidatos.length === 1) return candidatos[0];
  if (candidatos.length === 0) throw new Error(`Nenhum ${rotulo} encontrado para "${idOuTexto}".`);

  const opcoes = candidatos
    .slice(0, 5)
    .map((i) => `${getTexto(i)} (id ${i.id})`)
    .join('; ');
  throw new Error(
    `Encontrei ${candidatos.length} ${rotulo}s parecidos: ${opcoes}. Peça ao Yuri para especificar e use o id.`
  );
};

// Garante categoria válida e o tipo certo (aporte é despesa; rendimento e resgate são receita)
const TIPO_FIXO = {
  [CATEGORIA_APORTE]: 'despesa',
  [CATEGORIA_RENDIMENTO]: 'receita',
  [CATEGORIA_RESGATE]: 'receita'
};

export const resolverCategoriaFinanceira = (categoria, tipo) => {
  const lista = tipo === 'receita' ? CATEGORIAS_RECEITA : CATEGORIAS_DESPESA;
  const alvo = norm(categoria);
  const achada = [...CATEGORIAS_RECEITA, ...CATEGORIAS_DESPESA].find((c) => norm(c) === alvo);
  if (achada && TIPO_FIXO[achada]) return { category: achada, type: TIPO_FIXO[achada] };
  if (achada && lista.includes(achada)) return { category: achada, type: tipo };
  return { category: 'Outros', type: tipo };
};

// Ações irreversíveis em massa exigem repetir o comando em até 60s
const confirmacoesPendentes = new Map();

export const confirmarAcaoDestrutiva = (chave, now = Date.now()) => {
  const expira = confirmacoesPendentes.get(chave);
  if (expira && expira > now) {
    confirmacoesPendentes.delete(chave);
    return true;
  }
  confirmacoesPendentes.set(chave, now + 60000);
  return false;
};

export const limparConfirmacoesPendentes = () => {
  confirmacoesPendentes.clear();
};

export const GRUPOS = {
  inbox: ['inbox', 'tarefa'],
  agenda: ['agenda', 'evento', 'compromisso'],
  financas: ['financas', 'financa', 'transacao', 'despesa', 'receita', 'gasto'],
  kanban: ['kanban', 'projeto'],
  ficha: ['ficha_treino', 'ficha', 'treino'],
  saude: ['peso', 'medida', 'sono', 'humor', 'saude']
};

export const grupoDe = (entidade) => Object.keys(GRUPOS).find((g) => GRUPOS[g].includes(norm(entidade)));

export const detectarIntencoesWeb = (termo) => {
  const querCambio = /(d[oó]lar|euro|bitcoin|btc|moeda|cota[cç][aã]o|c[aâ]mbio|libra)/i.test(termo);
  const querSelic = /(selic|juros|ipca|infla[cç][aã]o|cdi|copom|taxa)/i.test(termo);
  const querClima = /(clima|tempo|chuva|chover|temperatura|graus|calor|previs[aã]o)/i.test(termo);
  const especifica = querCambio || querSelic || querClima;
  const querNoticias =
    /(not[ií]cia|manchete|jornal|acontecendo|novidade|atualidade|mundo|pol[ií]tica|economia|esporte|jogo)/i.test(
      termo
    ) || !especifica;
  return { querCambio, querSelic, querClima, querNoticias, especifica };
};

// Extrai o nome da cidade a partir da consulta (ex.: "clima em São Paulo hoje" -> "São Paulo")
export const extrairCidadeDoClima = (consulta = '') => {
  const limpa = String(consulta)
    .replace(/[?!.,;]+/g, ' ')
    .replace(/\bprevis[aã]o\s+do\s+tempo\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Tenta capturar após preposições comuns ("em Sobral", "no Rio de Janeiro", "para Lisboa")
  const matchPrep = limpa.match(/(?:^|\s)(?:em|no|na|para|de|do|da)\s+(.+)$/i);
  let candidata = matchPrep ? matchPrep[1] : '';

  // 2. Fallback: se não houve preposição (ex.: "clima Curitiba"), remove palavras de clima/tempo
  if (!candidata) {
    candidata = limpa.replace(
      /(?:^|\s)(?:qual|como|esta|está|vai|o|a|os|as|clima|tempo|previs[aã]o|temperatura|graus|chuva|chover|calor|frio|hoje|amanh[aã]|agora|aqui|atualmente|semana|dia|noite|tarde|manh[aã]|por favor|me diga|pesquise|sobre)(?=\s|$)/gi,
      ' '
    );
  }

  // Remove termos temporais ou de preenchimento que costumam ficar no final da frase
  candidata = candidata
    .replace(
      /(?:^|\s)(?:hoje|amanh[aã]|agora|atualmente|aqui|essa semana|nesta semana|no momento|por favor|de hoje|de amanh[aã]|pra hoje|para hoje)(?=\s|$).*$/i,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();

  // Ignora sobras curtas demais ou referências genéricas
  if (candidata.length < 2 || /^(aqui|minha cidade|cidade|local)$/i.test(candidata)) {
    return null;
  }

  return candidata;
};
