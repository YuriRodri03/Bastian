// src/services/bastian/scenarioSimulator.js
// Motor puro de simulação preditiva "E se...?" (compras parceladas + investimentos com juros compostos).
import { CATEGORIA_APORTE, CATEGORIA_RESGATE, CATEGORIA_RENDIMENTO, normalizeDateISO } from '../../utils/financeUtils';

const isTransfer = (cat) =>
  cat === CATEGORIA_APORTE || cat === CATEGORIA_RESGATE || cat === CATEGORIA_RENDIMENTO;

const r2 = (n) => Number((Number(n) || 0).toFixed(2));

/**
 * Calcula a média mensal de receitas e despesas operacionais dos últimos 3 meses com registros.
 */
export function estimarBaseMensal(transactions = []) {
  const byMonth = new Map();

  (transactions || []).forEach((t) => {
    if ((t.status || 'pago') !== 'pago' || isTransfer(t.category)) return;
    const iso = t.date ? normalizeDateISO(t.date) : '';
    if (!iso || iso.length < 7) return;
    const ym = iso.slice(0, 7);
    if (!byMonth.has(ym)) byMonth.set(ym, { receitas: 0, despesas: 0 });
    const b = byMonth.get(ym);
    const val = Number(t.amount) || 0;
    if (t.type === 'receita') b.receitas += val;
    else if (t.type === 'despesa') b.despesas += val;
  });

  const recentKeys = Array.from(byMonth.keys()).sort().slice(-3);
  if (recentKeys.length === 0) {
    return { mesesAnalisados: 0, mediaReceitas: 0, mediaDespesas: 0, sobraMensal: 0 };
  }

  let sumRec = 0;
  let sumDesp = 0;
  recentKeys.forEach((k) => {
    sumRec += byMonth.get(k).receitas;
    sumDesp += byMonth.get(k).despesas;
  });

  const mediaReceitas = r2(sumRec / recentKeys.length);
  const mediaDespesas = r2(sumDesp / recentKeys.length);
  return {
    mesesAnalisados: recentKeys.length,
    mediaReceitas,
    mediaDespesas,
    sobraMensal: r2(mediaReceitas - mediaDespesas)
  };
}

/**
 * Simula o impacto de uma compra à vista ou parcelada nos próximos N meses de fluxo de caixa.
 */
export function simularCompraParcelada({
  descricao = 'Nova Compra',
  valor,
  parcelas = 1,
  transactions = [],
  saldoAtual = 0,
  goals = []
}) {
  const valorTotal = Math.max(0, Number(valor) || 0);
  const numParcelas = Math.min(48, Math.max(1, Math.round(Number(parcelas) || 1)));
  const valorParcela = r2(valorTotal / numParcelas);
  const base = estimarBaseMensal(transactions);
  const horizonte = Math.max(numParcelas, 6);

  const serie = [];
  let saldoBase = Number(saldoAtual) || 0;
  let saldoSimulado = Number(saldoAtual) || 0;
  let menorSaldoSimulado = saldoSimulado;

  const hoje = new Date();
  for (let i = 1; i <= horizonte; i += 1) {
    const dt = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
    const label = dt.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');

    saldoBase = r2(saldoBase + base.sobraMensal);
    const impactoMes = i <= numParcelas ? valorParcela : 0;
    saldoSimulado = r2(saldoSimulado + base.sobraMensal - impactoMes);
    if (saldoSimulado < menorSaldoSimulado) menorSaldoSimulado = saldoSimulado;

    serie.push({
      mes: label,
      saldoBase,
      saldoComCompra: saldoSimulado
    });
  }

  const novaSobraMensal = r2(base.sobraMensal - valorParcela);
  const comprometimentoPct =
    base.mediaReceitas > 0 ? Math.round((valorParcela / base.mediaReceitas) * 100) : null;

  let veredito = 'confortavel';
  let explicacao = 'A parcela cabe com folga na sua média mensal sem colocar seu saldo em risco.';
  if (menorSaldoSimulado < 0) {
    veredito = 'risco';
    explicacao = `Atenção: o saldo projetado fica negativo (mínimo de R$ ${menorSaldoSimulado.toFixed(2)}) durante o parcelamento.`;
  } else if (novaSobraMensal < 0 || (comprometimentoPct !== null && comprometimentoPct >= 25)) {
    veredito = 'atencao';
    explicacao = 'A parcela consome sua margem mensal e pode atrasar aportes nas suas Metas (Caixinhas).';
  }

  // Impacto nas caixinhas ativas
  const metasImpactadas = (goals || [])
    .filter((g) => (Number(g.currentAmount) || 0) < (Number(g.targetAmount) || 0))
    .slice(0, 3)
    .map((g) => {
      const restante = Math.max(0, (Number(g.targetAmount) || 0) - (Number(g.currentAmount) || 0));
      const mesesAntes = base.sobraMensal > 0 ? Math.ceil(restante / base.sobraMensal) : null;
      const mesesDepois = novaSobraMensal > 0 ? Math.ceil(restante / novaSobraMensal) : null;
      return {
        titulo: g.title,
        mesesAntes,
        mesesDepois
      };
    });

  return {
    tipo: 'compra_parcelada',
    titulo: descricao,
    valorTotal,
    parcelas: numParcelas,
    valorParcela,
    baseMensal: base,
    novaSobraMensal,
    comprometimentoPct,
    menorSaldoSimulado,
    veredito,
    explicacao,
    metasImpactadas,
    serie
  };
}

/**
 * Simula acúmulo de patrimônio com juros compostos (ex.: 100% do CDI / Selic).
 */
export function simularInvestimento({
  titulo = 'Projeção de Investimento',
  valorInicial = 0,
  aporteMensal = 0,
  meses = 24,
  taxaAnual = 13.75
}) {
  const inicial = Math.max(0, Number(valorInicial) || 0);
  const aporte = Math.max(0, Number(aporteMensal) || 0);
  const horizonte = Math.min(360, Math.max(1, Math.round(Number(meses) || 12)));
  const taxaAno = Math.max(0, Number(taxaAnual) || 0);
  const taxaMensal = Math.pow(1 + taxaAno / 100, 1 / 12) - 1;

  let patrimonio = inicial;
  let totalAportado = inicial;
  const serie = [];
  const step = horizonte > 24 ? Math.ceil(horizonte / 18) : 1;

  for (let m = 1; m <= horizonte; m += 1) {
    patrimonio = patrimonio * (1 + taxaMensal) + aporte;
    totalAportado += aporte;

    if (m === 1 || m === horizonte || m % step === 0) {
      serie.push({
        mes: `${m}m`,
        aportado: r2(totalAportado),
        patrimonio: r2(patrimonio),
        juros: r2(patrimonio - totalAportado)
      });
    }
  }

  const patrimonioFinal = r2(patrimonio);
  const totalInvestido = r2(totalAportado);
  const jurosAcumulados = r2(patrimonioFinal - totalInvestido);
  const rendaPassivaMensal = r2(patrimonioFinal * taxaMensal);

  return {
    tipo: 'investimento',
    titulo,
    valorInicial: inicial,
    aporteMensal: aporte,
    meses: horizonte,
    taxaAnual: taxaAno,
    totalInvestido,
    jurosAcumulados,
    patrimonioFinal,
    rendaPassivaMensal,
    serie
  };
}
