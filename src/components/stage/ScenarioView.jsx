// src/components/stage/ScenarioView.jsx
import React from 'react';
import {
  Sparkles, CheckCircle2, AlertTriangle, AlertCircle, TrendingUp, PiggyBank
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip
} from 'recharts';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const toBRL = (v) => BRL.format(Number(v) || 0);

export default function ScenarioView({ data }) {
  if (!data) return null;

  if (data.tipo === 'investimento') {
    return (
      <div className="space-y-4">
        <div className="bg-gradient-to-br from-emerald-500/15 via-cyan-500/10 to-transparent border border-emerald-500/30 rounded-2xl p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-1">
            <TrendingUp className="w-4 h-4" />
            <span>Simulação de Juros Compostos ({data.taxaAnual}% a.a.)</span>
          </div>
          <div className="font-mono text-2xl font-bold text-white">{toBRL(data.patrimonioFinal)}</div>
          <p className="text-xs text-slate-300 mt-1">
            Em <strong className="text-white">{data.meses} meses</strong> aportando{' '}
            <strong className="text-emerald-300">{toBRL(data.aporteMensal)}/mês</strong>
            {data.valorInicial > 0 ? ` (partindo de ${toBRL(data.valorInicial)})` : ''}.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="bg-black/30 border border-white/10 rounded-xl p-2.5 text-center">
            <div className="text-[10px] text-slate-400">Aportado</div>
            <div className="font-mono text-xs font-bold text-slate-200 mt-0.5">{toBRL(data.totalInvestido)}</div>
          </div>
          <div className="bg-black/30 border border-white/10 rounded-xl p-2.5 text-center">
            <div className="text-[10px] text-slate-400">Juros ganhos</div>
            <div className="font-mono text-xs font-bold text-emerald-400 mt-0.5">+{toBRL(data.jurosAcumulados)}</div>
          </div>
          <div className="bg-black/30 border border-white/10 rounded-xl p-2.5 text-center">
            <div className="text-[10px] text-slate-400">Renda/mês</div>
            <div className="font-mono text-xs font-bold text-cyan-300 mt-0.5">{toBRL(data.rendaPassivaMensal)}</div>
          </div>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.serie || []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="simPatrimonio" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
              <XAxis dataKey="mes" stroke="#ffffff40" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis stroke="#ffffff40" fontSize={10} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0f172a', borderColor: '#ffffff1a', borderRadius: '12px', fontSize: '12px' }}
                formatter={(val, name) => [toBRL(val), name === 'patrimonio' ? 'Patrimônio' : 'Aportado']}
              />
              <Area type="monotone" dataKey="aportado" stroke="#64748b" strokeWidth={1.5} fill="transparent" strokeDasharray="4 4" />
              <Area type="monotone" dataKey="patrimonio" stroke="#10b981" strokeWidth={2.5} fill="url(#simPatrimonio)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  // Compra / Parcelamento
  const verdictMeta =
    data.veredito === 'risco'
      ? { cls: 'bg-rose-500/15 border-rose-500/35 text-rose-200', icon: AlertCircle, label: 'Risco de Déficit' }
      : data.veredito === 'atencao'
        ? { cls: 'bg-amber-500/15 border-amber-500/35 text-amber-200', icon: AlertTriangle, label: 'Atenção à Margem' }
        : { cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200', icon: CheckCircle2, label: 'Cenário Confortável' };
  const VerdictIcon = verdictMeta.icon;

  return (
    <div className="space-y-4">
      <div className={`border rounded-2xl p-4 ${verdictMeta.cls}`}>
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
            <VerdictIcon className="w-4 h-4 shrink-0" />
            {verdictMeta.label}
          </span>
          <span className="font-mono text-xs font-bold">
            {data.parcelas}x de {toBRL(data.valorParcela)}
          </span>
        </div>
        <p className="text-xs opacity-90 leading-relaxed">{data.explicacao}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-black/30 border border-white/10 rounded-xl p-3">
          <div className="text-[10px] text-slate-400">Nova sobra média/mês</div>
          <div className={`font-mono text-sm font-bold mt-0.5 ${data.novaSobraMensal >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {toBRL(data.novaSobraMensal)}
          </div>
        </div>
        <div className="bg-black/30 border border-white/10 rounded-xl p-3">
          <div className="text-[10px] text-slate-400">Menor saldo projetado</div>
          <div className={`font-mono text-sm font-bold mt-0.5 ${data.menorSaldoSimulado >= 0 ? 'text-cyan-300' : 'text-rose-400'}`}>
            {toBRL(data.menorSaldoSimulado)}
          </div>
        </div>
      </div>

      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data.serie || []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="simCompra" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
            <XAxis dataKey="mes" stroke="#ffffff40" fontSize={10} tickLine={false} axisLine={false} />
            <YAxis stroke="#ffffff40" fontSize={10} tickLine={false} axisLine={false} />
            <Tooltip
              contentStyle={{ backgroundColor: '#0f172a', borderColor: '#ffffff1a', borderRadius: '12px', fontSize: '12px' }}
              formatter={(val, name) => [toBRL(val), name === 'saldoComCompra' ? 'Com a compra' : 'Sem a compra']}
            />
            <Area type="monotone" dataKey="saldoBase" stroke="#64748b" strokeWidth={1.5} fill="transparent" strokeDasharray="4 4" />
            <Area type="monotone" dataKey="saldoComCompra" stroke="#22d3ee" strokeWidth={2.5} fill="url(#simCompra)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {Array.isArray(data.metasImpactadas) && data.metasImpactadas.length > 0 && (
        <div className="bg-black/25 border border-white/10 rounded-xl p-3 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <PiggyBank className="w-3.5 h-3.5 text-emerald-400" /> Impacto nas Caixinhas
          </div>
          {data.metasImpactadas.map((m) => (
            <div key={m.titulo} className="flex items-center justify-between text-xs text-slate-300">
              <span className="truncate pr-2">{m.titulo}</span>
              <span className="font-mono text-[11px] text-cyan-300 shrink-0">
                {m.mesesAntes ? `${m.mesesAntes}m` : '--'} → {m.mesesDepois ? `${m.mesesDepois}m` : 'adiada'}
              </span>
            </div>
          ))}
        </div>
      )}

      <p className="text-[10px] text-slate-500 flex items-center gap-1">
        <Sparkles className="w-3 h-3 text-cyan-400" />
        Baseado na média dos últimos {data.baseMensal?.mesesAnalisados || 0} mês(es) pagos no seu Financeiro.
      </p>
    </div>
  );
}
