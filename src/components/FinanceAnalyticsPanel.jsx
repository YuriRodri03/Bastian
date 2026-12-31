// src/components/FinanceAnalyticsPanel.jsx
import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine
} from 'recharts';
import {
  BarChart3,
  TrendingUp,
  Activity,
  ChevronDown,
  Filter,
  X,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import { normalizeDateISO, MESES, CORES_GRAFICO } from '../utils/financeUtils';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const toBRL = (v) => BRL.format(Number(v) || 0);
const toCompact = (v) => {
  const abs = Math.abs(v);
  if (abs >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return String(Math.round(v));
};

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const CAT_APORTE = 'Aporte de Investimento';
const CAT_RESGATE = 'Resgate de Investimento';
const CAT_REND_CART = 'Rendimento de Investimento';

const isInvestTransfer = (cat) =>
  cat === CAT_APORTE || cat === CAT_RESGATE || cat === CAT_REND_CART;

const ChartTooltip = ({ active, payload, label, hideValues }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-slate-900/95 border border-white/15 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl min-w-[175px]">
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 border-b border-white/10 pb-1.5">
        {label}
      </div>
      <div className="space-y-1.5">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-slate-300 font-medium">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-bold text-white">
              {hideValues ? 'R$ •••••' : toBRL(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function FinanceAnalyticsPanel({
  transactions = [],
  filterMonth,
  filterYear,
  isProjected,
  hideValues,
  activeCategoryFilter = '',
  onSelectMonth,
  onSelectCategory,
  embedded = false
}) {
  const [activeChart, setActiveChart] = useState('fluxo'); // 'fluxo' | 'patrimonio' | 'ritmo'
  const [isExpanded, setIsExpanded] = useState(true);

  const anoReferencia =
    filterYear === 'all' ? String(new Date().getFullYear()) : String(filterYear);

  // Filtra status de acordo com Visão Real vs Projeção
  const validTxs = useMemo(() => {
    return (transactions || [])
      .filter((t) => (isProjected ? true : (t.status || 'pago') === 'pago'))
      .map((t) => ({
        ...t,
        _iso: normalizeDateISO(t.date),
        _amt: Number(t.amount) || 0
      }))
      .filter((t) => Boolean(t._iso));
  }, [transactions, isProjected]);

  /* ---------------- 1. Fluxo Mensal (12 meses do ano) ---------------- */
  const fluxoMensalData = useMemo(() => {
    const meses = MESES_CURTOS.map((label, idx) => ({
      mesNum: String(idx + 1).padStart(2, '0'),
      mes: label,
      receitas: 0,
      despesas: 0,
      aportes: 0,
      balanco: 0
    }));

    validTxs.forEach((t) => {
      if (!t._iso.startsWith(`${anoReferencia}-`)) return;
      const mIdx = Number(t._iso.slice(5, 7)) - 1;
      if (mIdx < 0 || mIdx > 11) return;

      if (t.category === CAT_APORTE) {
        meses[mIdx].aportes += t._amt;
      } else if (!isInvestTransfer(t.category)) {
        if (t.type === 'receita') meses[mIdx].receitas += t._amt;
        else meses[mIdx].despesas += t._amt;
      }
    });

    return meses.map((m) => ({
      ...m,
      receitas: Math.round(m.receitas * 100) / 100,
      despesas: Math.round(m.despesas * 100) / 100,
      balanco: Math.round((m.receitas - m.despesas) * 100) / 100
    }));
  }, [validTxs, anoReferencia]);

  /* ---------------- 2. Evolução Patrimonial Acumulada ---------------- */
  const patrimonioData = useMemo(() => {
    const porMes = new Map();

    validTxs.forEach((t) => {
      const ym = t._iso.slice(0, 7); // YYYY-MM
      if (!porMes.has(ym)) {
        porMes.set(ym, { deltaCaixa: 0, deltaCarteira: 0 });
      }
      const bucket = porMes.get(ym);

      if (t.category === CAT_APORTE) {
        bucket.deltaCaixa -= t._amt;
        bucket.deltaCarteira += t._amt;
      } else if (t.category === CAT_RESGATE) {
        bucket.deltaCaixa += t._amt;
        bucket.deltaCarteira -= t._amt;
      } else if (t.category === CAT_REND_CART) {
        bucket.deltaCarteira += t._amt;
      } else if (t.type === 'receita') {
        bucket.deltaCaixa += t._amt;
      } else {
        bucket.deltaCaixa -= t._amt;
      }
    });

    const sortedKeys = Array.from(porMes.keys()).sort();
    let accCaixa = 0;
    let accCarteira = 0;

    const serieCompleta = sortedKeys.map((ym) => {
      const { deltaCaixa, deltaCarteira } = porMes.get(ym);
      accCaixa += deltaCaixa;
      accCarteira += deltaCarteira;
      const [y, m] = ym.split('-');
      return {
        ym,
        label: `${MESES_CURTOS[Number(m) - 1]}/${y.slice(2)}`,
        caixa: Math.round(accCaixa * 100) / 100,
        investido: Math.round(Math.max(0, accCarteira) * 100) / 100,
        total: Math.round((accCaixa + Math.max(0, accCarteira)) * 100) / 100
      };
    });

    // Se um ano específico estiver filtrado, exibe os meses daquele ano mantendo o saldo acumulado real anterior
    if (filterYear !== 'all') {
      const doAno = serieCompleta.filter((item) => item.ym.startsWith(`${anoReferencia}-`));
      return doAno.length > 0 ? doAno : serieCompleta.slice(-12);
    }
    return serieCompleta.slice(-18);
  }, [validTxs, filterYear, anoReferencia]);

  /* ---------------- 3. Ritmo de Gastos Diário no Mês ----------------- */
  const mesRitmo =
    filterMonth === 'all'
      ? String(new Date().getMonth() + 1).padStart(2, '0')
      : filterMonth;

  const { ritmoDiarioData, receitaMesRitmo } = useMemo(() => {
    const prefixo = `${anoReferencia}-${mesRitmo}-`;
    const diasNoMes = new Date(Number(anoReferencia), Number(mesRitmo), 0).getDate();
    const gastosPorDia = Array(diasNoMes + 1).fill(0);
    let recTotal = 0;

    validTxs.forEach((t) => {
      if (!t._iso.startsWith(prefixo)) return;
      if (isInvestTransfer(t.category)) return;
      if (t.type === 'receita') {
        recTotal += t._amt;
      } else {
        const dia = Number(t._iso.slice(8, 10));
        if (dia >= 1 && dia <= diasNoMes) gastosPorDia[dia] += t._amt;
      }
    });

    let acumulado = 0;
    const pontos = [];
    for (let d = 1; d <= diasNoMes; d++) {
      acumulado += gastosPorDia[d];
      pontos.push({
        dia: String(d).padStart(2, '0'),
        gastoDia: Math.round(gastosPorDia[d] * 100) / 100,
        acumulado: Math.round(acumulado * 100) / 100
      });
    }

    return {
      ritmoDiarioData: pontos,
      receitaMesRitmo: Math.round(recTotal * 100) / 100
    };
  }, [validTxs, anoReferencia, mesRitmo]);

  /* ---------------- 4. Ranking Interativo de Despesas ---------------- */
  const { rankingCategorias, totalDespesasPeriodo, comparativoMesAnterior } = useMemo(() => {
    const mapa = new Map();
    let totalPeriodo = 0;

    const matchPeriodo = (iso) => {
      if (filterYear !== 'all' && !iso.startsWith(`${filterYear}-`)) return false;
      if (filterMonth !== 'all' && iso.slice(5, 7) !== filterMonth) return false;
      return true;
    };

    validTxs.forEach((t) => {
      if (t.type !== 'despesa' || isInvestTransfer(t.category)) return;
      if (!matchPeriodo(t._iso)) return;
      totalPeriodo += t._amt;
      mapa.set(t.category, (mapa.get(t.category) || 0) + t._amt);
    });

    const lista = Array.from(mapa.entries())
      .map(([name, value], idx) => ({
        name,
        value: Math.round(value * 100) / 100,
        pct: totalPeriodo > 0 ? Math.round((value / totalPeriodo) * 100) : 0,
        color: CORES_GRAFICO[idx % CORES_GRAFICO.length]
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    // Comparativo com mês anterior (quando um mês específico está selecionado)
    let variacaoPct = null;
    if (filterMonth !== 'all' && filterYear !== 'all') {
      const mAtual = Number(filterMonth);
      const yAtual = Number(filterYear);
      const prevDate = new Date(yAtual, mAtual - 2, 1);
      const prevPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}-`;

      const totalAnterior = validTxs
        .filter((t) => t.type === 'despesa' && !isInvestTransfer(t.category) && t._iso.startsWith(prevPrefix))
        .reduce((acc, t) => acc + t._amt, 0);

      if (totalAnterior > 0) {
        variacaoPct = Math.round(((totalPeriodo - totalAnterior) / totalAnterior) * 100);
      }
    }

    return {
      rankingCategorias: lista,
      totalDespesasPeriodo: totalPeriodo,
      comparativoMesAnterior: variacaoPct
    };
  }, [validTxs, filterMonth, filterYear]);

  const nomeMesRitmo = MESES.find((m) => m.valor === mesRitmo)?.nome || mesRitmo;

  const handleBarClick = (state) => {
    const clickedMesNum = state?.activePayload?.[0]?.payload?.mesNum;
    if (!clickedMesNum || !onSelectMonth) return;
    onSelectMonth(filterMonth === clickedMesNum ? 'all' : clickedMesNum);
  };

  return (
    <section
      className={
        embedded
          ? 'w-full overflow-hidden'
          : 'w-full max-w-7xl mb-6 sm:mb-8 surface-secondary rounded-2xl sm:rounded-3xl backdrop-blur-xl overflow-hidden'
      }
    >
      {/* Cabeçalho do Painel */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-black/20">
        <div className="flex items-center justify-between md:justify-start gap-3">
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-expanded={isExpanded}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
              <BarChart3 size={17} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                Radar Financeiro Interativo
                {isProjected && (
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                    Projeção
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-400">
                Clique nas barras ou categorias para filtrar o extrato
              </p>
            </div>
            <ChevronDown
              size={16}
              className={`text-slate-400 group-hover:text-white transition-transform ml-1 ${
                isExpanded ? '' : '-rotate-90'
              }`}
            />
          </button>
        </div>

        {isExpanded && (
          <div className="flex items-center gap-2 flex-wrap">
            {comparativoMesAnterior !== null && (
              <div
                className={`flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl border ${
                  comparativoMesAnterior <= 0
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                    : 'bg-rose-500/10 text-rose-300 border-rose-500/25'
                }`}
                title="Variação das despesas em relação ao mês anterior"
              >
                {comparativoMesAnterior <= 0 ? (
                  <ArrowDownRight size={13} />
                ) : (
                  <ArrowUpRight size={13} />
                )}
                <span>
                  {comparativoMesAnterior > 0 ? '+' : ''}
                  {comparativoMesAnterior}% vs mês ant.
                </span>
              </div>
            )}

            <div className="flex bg-black/40 p-1 rounded-xl border border-white/10 w-full sm:w-auto">
              {[
                { id: 'fluxo', label: 'Fluxo Mensal', icon: BarChart3 },
                { id: 'patrimonio', label: 'Patrimônio', icon: TrendingUp },
                { id: 'ritmo', label: 'Ritmo Diário', icon: Activity }
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeChart === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveChart(tab.id)}
                    aria-pressed={active}
                    className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                      active
                        ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-500/40 shadow-sm'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon size={13} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Corpo do Painel */}
      {isExpanded && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 p-5 sm:p-6">
          {/* Coluna Principal: Gráfico */}
          <div className="lg:col-span-2 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-300">
                {activeChart === 'fluxo' && `Receitas vs. Despesas em ${anoReferencia} (clique em um mês para filtrar)`}
                {activeChart === 'patrimonio' && 'Evolução Acumulada: Caixa, Carteira e Total'}
                {activeChart === 'ritmo' && `Gasto Acumulado Dia a Dia · ${nomeMesRitmo}/${anoReferencia}`}
              </span>
              {activeChart === 'fluxo' && filterMonth !== 'all' && (
                <button
                  type="button"
                  onClick={() => onSelectMonth?.('all')}
                  className="text-[11px] font-bold text-cyan-300 hover:text-cyan-200 flex items-center gap-1 bg-cyan-500/10 px-2.5 py-1 rounded-lg border border-cyan-500/25"
                >
                  <X size={12} /> Ver ano todo
                </button>
              )}
            </div>

            <div className="h-[260px] sm:h-[290px] w-full bg-black/25 border border-white/5 rounded-2xl p-3">
              {activeChart === 'fluxo' && (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={fluxoMensalData}
                    onClick={handleBarClick}
                    className="cursor-pointer"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="mes" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#64748b"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (hideValues ? '•••' : toCompact(v))}
                    />
                    <Tooltip content={<ChartTooltip hideValues={hideValues} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    <Bar dataKey="receitas" name="Receitas" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={22} />
                    <Bar dataKey="despesas" name="Despesas" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={22} />
                    <Line
                      type="monotone"
                      dataKey="balanco"
                      name="Balanço"
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: '#38bdf8' }}
                      activeDot={{ r: 5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              )}

              {activeChart === 'patrimonio' && (
                patrimonioData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Sem histórico suficiente para montar a curva patrimonial.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={patrimonioData}>
                      <defs>
                        <linearGradient id="gradTotal" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="gradInvest" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis
                        stroke="#64748b"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => (hideValues ? '•••' : toCompact(v))}
                      />
                      <Tooltip content={<ChartTooltip hideValues={hideValues} />} />
                      <Area
                        type="monotone"
                        dataKey="total"
                        name="Patrimônio Total"
                        stroke="#818cf8"
                        strokeWidth={2.5}
                        fill="url(#gradTotal)"
                      />
                      <Area
                        type="monotone"
                        dataKey="investido"
                        name="Investido"
                        stroke="#10b981"
                        strokeWidth={2}
                        fill="url(#gradInvest)"
                      />
                      <Line
                        type="monotone"
                        dataKey="caixa"
                        name="Saldo em Conta"
                        stroke="#38bdf8"
                        strokeWidth={1.8}
                        strokeDasharray="4 4"
                        dot={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )
              )}

              {activeChart === 'ritmo' && (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={ritmoDiarioData}>
                    <defs>
                      <linearGradient id="gradRitmo" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="dia" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#64748b"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (hideValues ? '•••' : toCompact(v))}
                    />
                    <Tooltip content={<ChartTooltip hideValues={hideValues} />} />
                    {receitaMesRitmo > 0 && (
                      <ReferenceLine
                        y={receitaMesRitmo}
                        stroke="#10b981"
                        strokeDasharray="5 5"
                        label={{
                          value: hideValues ? 'Receita' : `Receita (${toCompact(receitaMesRitmo)})`,
                          position: 'insideTopRight',
                          fill: '#34d399',
                          fontSize: 10
                        }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="acumulado"
                      name="Gasto Acumulado"
                      stroke="#f43f5e"
                      strokeWidth={2.5}
                      fill="url(#gradRitmo)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Coluna Direita: Ranking Interativo de Categorias */}
          <div className="lg:col-span-1 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Filter size={13} className="text-indigo-400" />
                Top Despesas (clique p/ filtrar)
              </span>
              {activeCategoryFilter && (
                <button
                  type="button"
                  onClick={() => onSelectCategory?.('')}
                  className="text-[10px] font-bold text-rose-300 hover:text-rose-200 flex items-center gap-0.5"
                >
                  <X size={11} /> Limpar
                </button>
              )}
            </div>

            <div className="flex-1 bg-black/25 border border-white/5 rounded-2xl p-3.5 space-y-3 overflow-y-auto max-h-[290px] custom-scrollbar">
              {rankingCategorias.length === 0 ? (
                <div className="h-full min-h-[200px] flex items-center justify-center text-xs text-slate-500 text-center">
                  Sem despesas registradas neste período.
                </div>
              ) : (
                rankingCategorias.map((cat) => {
                  const isSelected = activeCategoryFilter.toLowerCase() === cat.name.toLowerCase();
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => onSelectCategory?.(isSelected ? '' : cat.name)}
                      className={`w-full text-left p-2 rounded-xl border transition-all ${
                        isSelected
                          ? 'bg-indigo-500/20 border-indigo-400/50 shadow-sm'
                          : 'bg-white/[0.02] border-transparent hover:bg-white/5 hover:border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                        <span className="font-semibold text-slate-200 truncate flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.name}
                        </span>
                        <span className="font-mono font-bold text-slate-200 shrink-0">
                          {hideValues ? 'R$ •••' : toBRL(cat.value)}
                          <span className="text-[10px] text-slate-400 ml-1">({cat.pct}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, cat.pct)}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </button>
                  );
                })
              )}

              {totalDespesasPeriodo > 0 && (
                <div className="pt-2 border-t border-white/10 flex justify-between text-[11px] text-slate-400 px-1">
                  <span>Total operacional no período</span>
                  <span className="font-mono font-bold text-slate-200">
                    {hideValues ? 'R$ •••••' : toBRL(totalDespesasPeriodo)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}