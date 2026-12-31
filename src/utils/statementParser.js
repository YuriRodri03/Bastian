// src/utils/statementParser.js
// Parser puro de extratos bancários (OFX/QFX e CSV de bancos brasileiros) + auto-categorização e dedup.

const norm = (str) =>
  String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Converte valores monetários em formato BR ("1.234,56", "R$ -45,90", "(89,90)") ou US ("-1234.56")
 * para Number com sinal preservado.
 */
export function parseAmountNumber(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  let str = String(raw || '').trim();
  if (!str) return NaN;

  let negative = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    negative = true;
    str = str.slice(1, -1).trim();
  }
  str = str.replace(/R\$/gi, '').replace(/\s+/g, '');
  if (str.startsWith('-')) {
    negative = true;
    str = str.slice(1);
  } else if (str.startsWith('+')) {
    str = str.slice(1);
  }

  // Detecta formato BR (vírgula decimal) vs US (ponto decimal)
  const hasComma = str.includes(',');
  const hasDot = str.includes('.');

  if (hasComma && hasDot) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      // 1.234,56 -> 1234.56
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // 1,234.56 -> 1234.56
      str = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    // 45,90 -> 45.90
    str = str.replace(',', '.');
  }

  const num = Number(str);
  if (!Number.isFinite(num)) return NaN;
  return negative ? -Math.abs(num) : num;
}

/**
 * Normaliza datas em DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD ou YYYYMMDD (OFX) para YYYY-MM-DD.
 */
export function parseStatementDate(raw) {
  const str = String(raw || '').trim();
  if (!str) return null;

  // OFX: 20261230120000[-3:BRT] ou 20261230
  const ofx = str.match(/^(\d{4})(\d{2})(\d{2})/);
  if (ofx) {
    const [, y, m, d] = ofx;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  // ISO: YYYY-MM-DD ou YYYY/MM/DD
  const iso = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    const [, y, m, d] = iso;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // BR: DD/MM/YYYY ou DD-MM-YYYY ou DD/MM/YY
  const br = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (br) {
    const [, d, m, yRaw] = br;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  return null;
}

/**
 * Categoriza automaticamente descrições comuns de extratos bancários brasileiros
 * usando exatamente as categorias oficiais de financeUtils.jsx.
 */
export function categorizarExtrato(description, type = 'despesa') {
  const text = norm(description);

  if (type === 'receita') {
    if (/\b(salario|folha|holerite|pro labore|pro-labore|pagamento empresa)\b/.test(text)) return 'Salário';
    if (/\b(bolsa|auxilio|capes|cnpq|funcap|mestrado)\b/.test(text)) return 'Bolsa/Auxílio';
    if (/\b(rendimento|cdi|juros|dividendo|jcp|poupanca)\b/.test(text)) return 'Rendimento em Caixa (CDI)';
    if (/\b(resgate|aplicacao resgatada|cdb resgate|tesouro)\b/.test(text)) return 'Resgate de Investimento';
    if (/\b(estorno|cashback|devolucao)\b/.test(text)) return 'Cashback / Estorno';
    if (/\b(reembolso|rateio|divisao)\b/.test(text)) return 'Reembolso / Rateio';
    if (/\b(freela|freelance|projeto|consultoria|servico)\b/.test(text)) return 'Freelance';
    return 'Outros';
  }

  // Despesas
  if (/\b(ifood|rappi|aiqfome|restaurante|lanchonete|pizzaria|padaria|cafe|cafeteria|burger|mcdonalds|subway|acai|bar |churrasc)\b/.test(text)) {
    return 'Alimentação Fora';
  }
  if (/\b(supermercado|mercado|atacadao|assai|carrefour|extra|pao de acucar|hortifruti|acougue|mercearia|sam s club|sams club|cometa|sao luiz)\b/.test(text)) {
    return 'Mercado';
  }
  if (/\b(uber|99app|99 pop|99pop|cabify|posto|combustivel|gasolina|etanol|shell|ipiranga|br mania|estacionamento|pedagio|sem parar|metro|onibus)\b/.test(text)) {
    return 'Transporte';
  }
  if (/\b(netflix|spotify|amazon prime|prime video|disney|hbo|max|youtube|icloud|apple\.com|google one|chatgpt|openai|claude|github|vercel|notion|deezer|globoplay|gympass|wellhub)\b/.test(text)) {
    return 'Assinaturas';
  }
  if (/\b(enel|coelce|cagece|sabesp|cemig|copel|light|equatorial|vivo|claro|tim|oi |internet|fibra|energia|agua|gas|condominio|aluguel|iptu)\b/.test(text)) {
    return /\b(aluguel|condominio|iptu)\b/.test(text) ? 'Moradia' : 'Contas Fixas';
  }
  if (/\b(farmacia|drogaria|drogasil|pague menos|raia|panvel|medico|clinica|hospital|laboratorio|exame|dentista|unimed|hapvida|plano de saude|academia|smart fit|suplemento|whey|creatina)\b/.test(text)) {
    return 'Saúde';
  }
  if (/\b(curso|udemy|alura|rocketseat|faculdade|universidade|livraria|amazon livros|kindle|mensalidade escolar|idioma)\b/.test(text)) {
    return 'Educação';
  }
  if (/\b(cinema|ingresso|show|teatro|steam|playstation|xbox|nintendo|viagem|hotel|airbnb|booking|passagem|latam|azul|gol )\b/.test(text)) {
    return 'Lazer';
  }
  if (/\b(fatura|pagamento de fatura|cartao de credito|nubank fatura|inter fatura)\b/.test(text)) {
    return 'Cartão de Crédito';
  }
  if (/\b(aplicacao|investimento|cdb|tesouro|corretora|nuinvest|xp |btg |rico |aporte)\b/.test(text)) {
    return 'Aporte de Investimento';
  }

  return 'Outros';
}

/**
 * Parser de linha CSV respeitando aspas duplas.
 */
function splitCsvLine(line, delimiter) {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parseia arquivo OFX / QFX extraindo blocos <STMTTRN>.
 */
export function parseOFXStatement(rawText) {
  const text = String(rawText || '');
  const blocks = text.match(/<STMTTRN>[\s\S]*?(?:<\/STMTTRN>|(?=<STMTTRN>|<\/BANKTRANLIST>))/gi) || [];

  const getTag = (block, tag) => {
    const match = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
    return match ? match[1].trim() : '';
  };

  const results = [];
  blocks.forEach((block, index) => {
    const rawAmt = getTag(block, 'TRNAMT');
    const rawDate = getTag(block, 'DTPOSTED');
    const memo = getTag(block, 'MEMO');
    const name = getTag(block, 'NAME');
    const trnType = getTag(block, 'TRNTYPE').toUpperCase();

    const signedAmount = parseAmountNumber(rawAmt);
    const date = parseStatementDate(rawDate);
    const description = [name, memo]
      .filter(Boolean)
      .filter((val, idx, arr) => arr.indexOf(val) === idx)
      .join(' - ')
      .replace(/\s+/g, ' ')
      .trim() || 'Lançamento OFX';

    if (!date || !Number.isFinite(signedAmount) || signedAmount === 0) return;

    const type = signedAmount > 0 || trnType === 'CREDIT' || trnType === 'DEP'
      ? (signedAmount < 0 ? 'despesa' : 'receita')
      : 'despesa';

    const amount = Number(Math.abs(signedAmount).toFixed(2));
    results.push({
      id: `imp-ofx-${index}-${date}-${amount}`,
      date,
      description,
      amount,
      type,
      category: categorizarExtrato(description, type),
      status: 'pago',
      selected: true,
      isDuplicate: false
    });
  });

  return results;
}

/**
 * Parseia arquivo CSV de extratos bancários (Nubank, Inter, Itaú, Bradesco, C6, BTG, etc.).
 */
export function parseCSVStatement(rawText) {
  const cleaned = String(rawText || '').replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  // Encontra a primeira linha que parece cabeçalho (contém data + valor/descrição)
  let headerIdx = -1;
  let delimiter = ';';

  for (let i = 0; i < Math.min(lines.length, 15); i += 1) {
    const line = lines[i];
    const semiCount = (line.match(/;/g) || []).length;
    const commaCount = (line.match(/,/g) || []).length;
    const candDelim = semiCount >= commaCount ? ';' : ',';
    const cols = splitCsvLine(line, candDelim).map(norm);

    const hasDateCol = cols.some((c) => /^(data|date|dt|data lancamento|data da compra|data transacao)/.test(c));
    const hasAmtCol = cols.some((c) => /(valor|amount|value|quantia|credito|debito)/.test(c));
    if (hasDateCol && hasAmtCol) {
      headerIdx = i;
      delimiter = candDelim;
      break;
    }
  }

  // Fallback se não houver cabeçalho explícito: assume [data, descrição, valor]
  let dateCol = 0;
  let descCol = 1;
  let amountCol = 2;
  let typeCol = -1;
  let startRow = 0;

  if (headerIdx !== -1) {
    const headers = splitCsvLine(lines[headerIdx], delimiter).map(norm);
    dateCol = headers.findIndex((c) => /^(data|date|dt|data lancamento|data da compra|data transacao)/.test(c));
    amountCol = headers.findIndex((c) => /^(valor|amount|value|quantia|valor \(r\$\)|valor r\$)/.test(c) || c.includes('valor') || c.includes('amount'));
    descCol = headers.findIndex((c) =>
      /(descricao|historico|title|titulo|estabelecimento|lancamento|memo|nome|favorecido|detalhe|description)/.test(c)
    );
    typeCol = headers.findIndex((c) => /^(tipo|type|natureza|operacao|d\/c|c\/d)$/.test(c));

    if (descCol === -1) {
      descCol = headers.findIndex((_, idx) => idx !== dateCol && idx !== amountCol && idx !== typeCol);
    }
    startRow = headerIdx + 1;
  } else {
    const semiCount = (lines[0].match(/;/g) || []).length;
    const commaCount = (lines[0].match(/,/g) || []).length;
    delimiter = semiCount >= commaCount ? ';' : ',';
  }

  const results = [];
  for (let i = startRow; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i], delimiter);
    if (cells.length < 2) continue;

    const date = parseStatementDate(cells[dateCol]);
    const signedAmount = parseAmountNumber(cells[amountCol]);
    const rawDesc = descCol >= 0 ? String(cells[descCol] || '').trim() : '';
    const rawType = typeCol >= 0 ? norm(cells[typeCol]) : '';

    if (!date || !Number.isFinite(signedAmount) || signedAmount === 0) continue;

    let type = signedAmount < 0 ? 'despesa' : 'receita';
    if (rawType) {
      if (/^(d|deb|debito|despesa|saida|out)/.test(rawType)) type = 'despesa';
      else if (/^(c|cred|credito|receita|entrada|in)/.test(rawType)) type = 'receita';
    }

    const description = rawDesc || 'Lançamento CSV';
    const amount = Number(Math.abs(signedAmount).toFixed(2));

    results.push({
      id: `imp-csv-${i}-${date}-${amount}`,
      date,
      description,
      amount,
      type,
      category: categorizarExtrato(description, type),
      status: 'pago',
      selected: true,
      isDuplicate: false
    });
  }

  return results;
}

/**
 * Detecta automaticamente OFX/QFX vs CSV e parseia as transações.
 */
export function parseBankStatement(rawText, filename = '') {
  const text = String(rawText || '').trim();
  if (!text) return [];

  const lowerName = String(filename || '').toLowerCase();
  const looksLikeOFX =
    lowerName.endsWith('.ofx') ||
    lowerName.endsWith('.qfx') ||
    /<OFX>/i.test(text) ||
    /<STMTTRN>/i.test(text);

  return looksLikeOFX ? parseOFXStatement(text) : parseCSVStatement(text);
}

/**
 * Marca possíveis duplicatas comparando data, tipo, valor em centavos e descrição normalizada
 * contra as transações já existentes no Financeiro.
 */
export function markDuplicateTransactions(parsedItems = [], existingTransactions = []) {
  const existingKeys = existingTransactions.map((tx) => ({
    date: String(tx.date || '').slice(0, 10),
    type: tx.type,
    cents: Math.round(Math.abs(Number(tx.amount) || 0) * 100),
    desc: norm(tx.description)
  }));

  return parsedItems.map((item) => {
    const itemCents = Math.round(Math.abs(Number(item.amount) || 0) * 100);
    const itemDesc = norm(item.description);

    const isDuplicate = existingKeys.some((ex) => {
      if (ex.date !== item.date || ex.type !== item.type || ex.cents !== itemCents) return false;
      if (!ex.desc || !itemDesc) return true;
      return ex.desc === itemDesc || ex.desc.includes(itemDesc) || itemDesc.includes(ex.desc);
    });

    return {
      ...item,
      isDuplicate,
      selected: !isDuplicate
    };
  });
}
