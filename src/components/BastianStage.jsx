// src/components/BastianStage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStageStore } from '../store/useStageStore';
import { useAgendaStore } from '../store/useAgendaStore';
import { useInboxStore } from '../store/useInboxStore';
import { useUiStore } from '../store/useUiStore';
import BriefingView from './stage/BriefingView';
import WeeklyReviewView from './stage/WeeklyReviewView';
import DayWrapView from './stage/DayWrapView';
import ScenarioView from './stage/ScenarioView';
import DiagnosticsView from './stage/DiagnosticsView';
import {
  X, Sun, Cloud, CloudRain, CloudSun, Droplets, Thermometer, Moon, Activity,
  TrendingUp, TrendingDown, Landmark, Coins, Newspaper, ExternalLink,
  Wallet, PiggyBank, Clock, ArrowRight, Eye, EyeOff, Sparkles, MapPin,
  Calendar, CalendarCheck, CheckSquare, Kanban, Check, RefreshCw
} from 'lucide-react';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const toBRL = (v) => BRL.format(Number(v) || 0);

const getLocalISO = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatarDataCurta = (iso) => {
  if (!iso) return '';
  const limpa = String(iso).slice(0, 10);
  if (limpa === getLocalISO(0)) return 'Hoje';
  if (limpa === getLocalISO(1)) return 'Amanhã';
  const [y, m, d] = limpa.split('-');
  return y && m && d ? `${d}/${m}` : limpa;
};

/* ------------------------------------------------------------------ */
/* 1. Visualização: Clima                                              */
/* ------------------------------------------------------------------ */

const getWeatherIcon = (probChuva = 0, temp = 28) => {
  if (probChuva >= 60) return <CloudRain className="w-10 h-10 text-cyan-400" />;
  if (probChuva >= 30) return <CloudSun className="w-10 h-10 text-amber-300" />;
  if (temp >= 28) return <Sun className="w-10 h-10 text-amber-400" />;
  return <Cloud className="w-10 h-10 text-slate-300" />;
};

const ClimaView = ({ data }) => {
  const cidade = data?.cidade || 'Fortaleza, CE';
  const tempAtual = data?.tempAtual ?? '--';
  const sensacao = data?.sensacao ?? '--';
  const umidade = data?.umidade ?? '--';
  const max = data?.max ?? '--';
  const min = data?.min ?? '--';
  const probChuva = Number(data?.probChuva ?? 0);
  const previsaoHoraria = Array.isArray(data?.previsaoHoraria) ? data.previsaoHoraria : [];

  return (
    <div className="space-y-4">
      {/* Destaque Principal */}
      <div className="bg-gradient-to-br from-cyan-500/15 via-indigo-500/10 to-transparent border border-cyan-500/25 rounded-2xl p-5 flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300 mb-1">
            <MapPin size={13} />
            <span>{cidade}</span>
          </div>
          <div className="font-mono text-4xl font-bold text-white tracking-tight">
            {tempAtual !== '--' ? `${Math.round(Number(tempAtual))}°C` : '--'}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Mín <span className="font-mono text-slate-200">{min}°</span> · Máx{' '}
            <span className="font-mono text-slate-200">{max}°</span>
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-black/30 border border-white/10 shrink-0">
          {getWeatherIcon(probChuva, Number(tempAtual))}
        </div>
      </div>

      {/* Métricas Secundárias */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-black/30 border border-white/10 rounded-xl p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400 mb-1">
            <Thermometer size={12} className="text-amber-400" /> Sensação
          </div>
          <div className="font-mono text-sm font-bold text-white">
            {sensacao !== '--' ? `${sensacao}°C` : '--'}
          </div>
        </div>

        <div className="bg-black/30 border border-white/10 rounded-xl p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400 mb-1">
            <Droplets size={12} className="text-cyan-400" /> Umidade
          </div>
          <div className="font-mono text-sm font-bold text-white">
            {umidade !== '--' ? `${umidade}%` : '--'}
          </div>
        </div>

        <div className="bg-black/30 border border-white/10 rounded-xl p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400 mb-1">
            <CloudRain size={12} className="text-indigo-400" /> Chuva
          </div>
          <div className="font-mono text-sm font-bold text-cyan-300">{probChuva}%</div>
        </div>
      </div>

      {/* Barra de Probabilidade de Chuva */}
      <div className="bg-black/25 border border-white/5 rounded-xl p-3 space-y-1.5">
        <div className="flex justify-between text-[11px] font-semibold">
          <span className="text-slate-400">Risco de precipitação hoje</span>
          <span className="font-mono text-cyan-300">{probChuva}%</span>
        </div>
        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-indigo-400 rounded-full transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(0, probChuva))}%` }}
          />
        </div>
      </div>

      {/* Previsão Horária */}
      {previsaoHoraria.length > 0 && (
        <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-1">
          {previsaoHoraria.map((h, i) => (
            <div
              key={i}
              className="min-w-[64px] bg-white/5 border border-white/10 rounded-xl p-2 text-center shrink-0"
            >
              <div className="text-[10px] font-mono text-slate-400">{h.hora}</div>
              <div className="text-xs font-mono font-bold text-white my-1">{h.temp}°</div>
              <div className="text-[10px] font-mono text-cyan-400">{h.probChuva}%</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 2. Visualização: Cotações de Mercado                                */
/* ------------------------------------------------------------------ */

const MercadoView = ({ data }) => {
  const moedas = Array.isArray(data?.moedas) ? data.moedas : [];
  const selic = data?.selic || null;

  return (
    <div className="space-y-3.5">
      {moedas.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {moedas.map((m, idx) => {
            const varNum = Number(m.variacao);
            const hasVar = !Number.isNaN(varNum) && m.variacao !== undefined && m.variacao !== null;
            const isUp = varNum >= 0;

            return (
              <div
                key={m.codigo || idx}
                className="bg-black/30 border border-white/10 hover:border-white/20 rounded-2xl p-3.5 transition-all"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {m.nome || m.codigo}
                  </span>
                  {hasVar && (
                    <span
                      className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                        isUp
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {isUp ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                      {isUp ? '+' : ''}{varNum.toFixed(2)}%
                    </span>
                  )}
                </div>
                <div className="font-mono text-lg font-bold text-white">
                  {typeof m.valor === 'number' ? toBRL(m.valor) : m.valor}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selic && (
        <div className="bg-gradient-to-r from-indigo-500/15 to-purple-500/10 border border-indigo-500/30 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500/20 rounded-xl text-indigo-300 shrink-0">
              <Landmark size={18} />
            </div>
            <div>
              <div className="text-xs font-bold text-white">Taxa Selic Meta (BCB)</div>
              <div className="text-[11px] text-slate-400">
                {selic.data ? `Base: ${selic.data}` : 'Banco Central do Brasil'}
              </div>
            </div>
          </div>
          <div className="font-mono text-xl font-bold text-indigo-300">
            {selic.valor}% <span className="text-[10px] text-slate-400 font-sans">a.a.</span>
          </div>
        </div>
      )}

      {moedas.length === 0 && !selic && (
        <p className="text-xs text-slate-400 text-center py-6">
          Nenhuma cotação disponível no momento.
        </p>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 3. Visualização: Notícias                                           */
/* ------------------------------------------------------------------ */

const NoticiasView = ({ data }) => {
  const itens = Array.isArray(data?.itens) ? data.itens : [];

  if (itens.length === 0) {
    return (
      <p className="text-xs text-slate-400 text-center py-6">
        Nenhuma manchete encontrada para esta busca.
      </p>
    );
  }

  return (
    <div className="space-y-2.5 max-h-[340px] overflow-y-auto custom-scrollbar pr-1">
      {itens.map((item, idx) => {
        const Wrapper = item.link ? 'a' : 'div';
        const linkProps = item.link
          ? { href: item.link, target: '_blank', rel: 'noopener noreferrer' }
          : {};

        return (
          <Wrapper
            key={idx}
            {...linkProps}
            className="block p-3.5 bg-black/30 border border-white/10 hover:border-cyan-500/40 hover:bg-white/5 rounded-2xl transition-all group"
          >
            <div className="flex items-start justify-between gap-2.5">
              <h4 className="text-xs sm:text-sm font-semibold text-slate-100 group-hover:text-cyan-300 leading-snug transition-colors">
                {item.titulo}
              </h4>
              {item.link && (
                <ExternalLink
                  size={14}
                  className="text-slate-500 group-hover:text-cyan-400 shrink-0 mt-0.5 transition-colors"
                />
              )}
            </div>

            {(item.fonte || item.publicadoEm) && (
              <div className="flex items-center gap-2 mt-2 text-[10px] text-slate-400 font-medium">
                {item.fonte && (
                  <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300">
                    {item.fonte}
                  </span>
                )}
                {item.publicadoEm && <span className="font-mono">{item.publicadoEm}</span>}
              </div>
            )}
          </Wrapper>
        );
      })}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 4. Visualização: Resumo Financeiro                                  */
/* ------------------------------------------------------------------ */

const FinancasResumoView = ({ data, onNavigate }) => {
  const hide = useUiStore((s) => s.privacyMode);
  const toggleHide = useUiStore((s) => s.togglePrivacyMode);

  const saldo = Number(data?.saldo_atual_em_conta ?? 0);
  const investido = Number(data?.total_investido_na_carteira ?? 0);
  const receitas = Number(data?.receitas_pagas_no_mes ?? 0);
  const despesas = Number(data?.despesas_operacionais_pagas_no_mes ?? 0);
  const aPagar = Number(data?.contas_pendentes_a_pagar_no_mes ?? 0);
  const balanco = Number(data?.balanco_operacional_do_mes ?? receitas - despesas);

  const categorias = Object.entries(data?.gastos_por_categoria_no_mes || {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 4);

  const formatVal = (v, prefix = '') => (
    <span className={hide ? 'blur-sm select-none' : ''}>
      {prefix}{toBRL(v)}
    </span>
  );

  return (
    <div className="space-y-3.5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={toggleHide}
          className="text-[11px] font-semibold text-slate-400 hover:text-white flex items-center gap-1.5 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg transition-colors"
        >
          {hide ? <EyeOff size={12} className="text-amber-400" /> : <Eye size={12} />}
          {hide ? 'Mostrar valores' : 'Ocultar valores'}
        </button>
      </div>

      {/* Cards principais */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-indigo-500/15 border border-indigo-500/30 rounded-2xl p-3.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-indigo-200/80 mb-1">
            <Wallet size={12} className="text-indigo-300" /> Saldo em Conta
          </div>
          <div className={`font-mono text-base sm:text-lg font-bold ${saldo >= 0 ? 'text-white' : 'text-rose-400'}`}>
            {formatVal(saldo)}
          </div>
        </div>

        <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-2xl p-3.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-emerald-200/80 mb-1">
            <PiggyBank size={12} className="text-emerald-300" /> Investido
          </div>
          <div className="font-mono text-base sm:text-lg font-bold text-emerald-300">
            {formatVal(investido)}
          </div>
        </div>
      </div>

      {/* Fluxo do mês */}
      <div className="grid grid-cols-3 gap-2 bg-black/30 border border-white/10 rounded-2xl p-3 text-center">
        <div>
          <div className="text-[10px] uppercase font-bold text-slate-400">Receitas</div>
          <div className="font-mono text-xs font-bold text-emerald-400 mt-0.5">{formatVal(receitas)}</div>
        </div>
        <div className="border-x border-white/10">
          <div className="text-[10px] uppercase font-bold text-slate-400">Despesas</div>
          <div className="font-mono text-xs font-bold text-rose-400 mt-0.5">{formatVal(despesas)}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-center gap-1">
            <Clock size={10} className="text-amber-400" /> A Pagar
          </div>
          <div className="font-mono text-xs font-bold text-amber-300 mt-0.5">{formatVal(aPagar)}</div>
        </div>
      </div>

      {/* Balanço Líquido */}
      <div className="flex items-center justify-between bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs">
        <span className="font-semibold text-slate-300">Balanço operacional do mês</span>
        <span className={`font-mono font-bold ${balanco >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
          {formatVal(balanco, balanco >= 0 ? '+ ' : '')}
        </span>
      </div>

      {/* Top categorias de despesa */}
      {categorias.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
            Maiores gastos do mês
          </div>
          {categorias.map(([cat, val]) => (
            <div
              key={cat}
              className="flex items-center justify-between text-xs bg-black/25 border border-white/5 px-3 py-2 rounded-xl"
            >
              <span className="text-slate-300 font-medium truncate pr-2">{cat}</span>
              <span className="font-mono font-bold text-slate-200 shrink-0">{formatVal(val)}</span>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onNavigate('/financeiro')}
        className="w-full py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-500/20"
      >
        <span>Abrir Centro Financeiro</span>
        <ArrowRight size={14} />
      </button>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 5. Visualização: Produtividade (Agenda, Inbox & Kanban)             */
/* ------------------------------------------------------------------ */

const KANBAN_STATUS = {
  backlog: { label: 'Backlog', cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' },
  'in-progress': { label: 'Em Andamento', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  done: { label: 'Concluído', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' }
};

const ProdutividadeView = ({ data, onNavigate }) => {
  const compromissos = Array.isArray(data?.compromissos_agenda) ? data.compromissos_agenda : [];
  const tarefas = Array.isArray(data?.tarefas_inbox_pendentes) ? data.tarefas_inbox_pendentes : [];
  const projetos = Array.isArray(data?.quadro_kanban) ? data.quadro_kanban : [];

  const [aba, setAba] = useState(data?.abaInicial || 'agenda');
  const [concluindoKey, setConcluindoKey] = useState(null);
  const [erroAcao, setErroAcao] = useState('');

  useEffect(() => {
    if (data?.abaInicial) setAba(data.abaInicial);
  }, [data?.abaInicial]);

  const hoje = getLocalISO(0);

  const handleConcluirAgenda = async (ev) => {
    if (!ev?.id || concluindoKey) return;
    const key = `agenda-${ev.id}`;
    setConcluindoKey(key);
    setErroAcao('');
    try {
      await useAgendaStore.getState().toggleItemCompletion(ev.id, false);
      useStageStore.getState().updatePayload({
        compromissos_agenda: compromissos.filter((item) => String(item.id) !== String(ev.id))
      });
    } catch (err) {
      console.error('[BastianStage] Erro ao concluir compromisso:', err);
      setErroAcao('Não foi possível concluir o compromisso.');
    } finally {
      setConcluindoKey(null);
    }
  };

  const handleConcluirInbox = async (tarefa) => {
    if (!tarefa?.id || concluindoKey) return;
    const key = `inbox-${tarefa.id}`;
    setConcluindoKey(key);
    setErroAcao('');
    try {
      await useInboxStore.getState().toggleInboxTask(tarefa.id, false);
      useStageStore.getState().updatePayload({
        tarefas_inbox_pendentes: tarefas.filter((item) => String(item.id) !== String(tarefa.id))
      });
    } catch (err) {
      console.error('[BastianStage] Erro ao concluir tarefa:', err);
      setErroAcao('Não foi possível concluir a tarefa.');
    } finally {
      setConcluindoKey(null);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Seletor de Abas */}
      <div className="grid grid-cols-3 gap-1 bg-black/40 p-1 rounded-xl border border-white/10">
        {[
          { id: 'agenda', label: 'Agenda', count: compromissos.length, active: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
          { id: 'inbox', label: 'Inbox', count: tarefas.length, active: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
          { id: 'kanban', label: 'Kanban', count: projetos.length, active: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => { setAba(tab.id); setErroAcao(''); }}
            aria-pressed={aba === tab.id}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-all flex items-center justify-center gap-1.5 ${
              aba === tab.id
                ? tab.active
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>{tab.label}</span>
            <span className="font-mono text-[10px] opacity-80">({tab.count})</span>
          </button>
        ))}
      </div>

      {erroAcao && (
        <div role="alert" className="text-[11px] font-semibold text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
          {erroAcao}
        </div>
      )}

      {/* Lista da Aba Selecionada */}
      <div className="space-y-2 max-h-[300px] overflow-y-auto custom-scrollbar pr-1">
        {aba === 'agenda' && (
          compromissos.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              Nenhum compromisso próximo na agenda.
            </p>
          ) : (
            compromissos.map((ev, idx) => {
              const dataLabel = formatarDataCurta(ev.data);
              const isHoje = String(ev.data || '').slice(0, 10) === hoje;
              const isLoading = concluindoKey === `agenda-${ev.id}`;

              return (
                <div
                  key={ev.id ?? idx}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                    isHoje
                      ? 'bg-cyan-500/10 border-cyan-500/30'
                      : 'bg-black/30 border-white/10'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-semibold text-white truncate">
                      {ev.titulo}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                          isHoje
                            ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/30'
                            : 'bg-white/5 text-slate-300 border-white/10'
                        }`}
                      >
                        <Calendar size={10} /> {dataLabel}
                      </span>
                      {ev.hora && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-300 bg-white/5 px-2 py-0.5 rounded-md border border-white/10">
                          <Clock size={10} className="text-cyan-400" /> {ev.hora}
                        </span>
                      )}
                      {ev.categoria && (
                        <span className="text-[10px] uppercase font-bold text-slate-400">
                          {ev.categoria}
                        </span>
                      )}
                    </div>
                  </div>

                  {ev.id != null && (
                    <button
                      type="button"
                      onClick={() => handleConcluirAgenda(ev)}
                      disabled={Boolean(concluindoKey)}
                      title="Concluir compromisso"
                      aria-label={`Concluir compromisso ${ev.titulo}`}
                      className="p-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/25 transition-all shrink-0 disabled:opacity-50"
                    >
                      {isLoading ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                    </button>
                  )}
                </div>
              );
            })
          )
        )}

        {aba === 'inbox' && (
          tarefas.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              Nenhuma tarefa pendente no Inbox.
            </p>
          ) : (
            tarefas.map((t, idx) => {
              const dataLimpa = t.data ? String(t.data).slice(0, 10) : '';
              const atrasada = Boolean(dataLimpa && dataLimpa < hoje);
              const isLoading = concluindoKey === `inbox-${t.id}`;

              return (
                <div
                  key={t.id ?? idx}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 ${
                    atrasada
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : 'bg-black/30 border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <CheckSquare
                      size={15}
                      className={atrasada ? 'text-rose-400 shrink-0' : 'text-amber-400 shrink-0'}
                    />
                    <span className="text-xs sm:text-sm font-medium text-slate-100 truncate">
                      {t.titulo}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {dataLimpa && (
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                          atrasada
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                            : 'bg-white/5 text-slate-300 border-white/10'
                        }`}
                      >
                        {formatarDataCurta(dataLimpa)}
                      </span>
                    )}

                    {t.id != null && (
                      <button
                        type="button"
                        onClick={() => handleConcluirInbox(t)}
                        disabled={Boolean(concluindoKey)}
                        title="Concluir tarefa"
                        aria-label={`Concluir tarefa ${t.titulo}`}
                        className="p-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/25 transition-all disabled:opacity-50"
                      >
                        {isLoading ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )
        )}

        {aba === 'kanban' && (
          projetos.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              Nenhum cartão no quadro Kanban.
            </p>
          ) : (
            projetos.map((p, idx) => {
              const st = KANBAN_STATUS[p.coluna] || KANBAN_STATUS.backlog;
              return (
                <div
                  key={p.id ?? idx}
                  className="p-3 rounded-2xl bg-black/30 border border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Kanban size={14} className="text-indigo-400 shrink-0" />
                    <span className="text-xs sm:text-sm font-medium text-slate-100 truncate">
                      {p.titulo}
                    </span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${st.cls}`}>
                    {st.label}
                  </span>
                </div>
              );
            })
          )
        )}
      </div>

      {/* Atalho para a página */}
      <button
        type="button"
        onClick={() => onNavigate('/agenda')}
        className="w-full py-2.5 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-cyan-500/20"
      >
        <span>{aba === 'kanban' ? 'Abrir Quadro Kanban' : 'Abrir Agenda & Inbox'}</span>
        <ArrowRight size={14} />
      </button>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Configuração de cabeçalho por tipo de visualização                  */
/* ------------------------------------------------------------------ */

const STAGE_META = {
  briefing: { label: 'Briefing Executivo', icon: Sparkles, accent: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/35' },
  day_wrap: { label: 'Encerramento do Dia', icon: Moon, accent: 'text-purple-300 bg-purple-500/15 border-purple-500/35' },
  scenario: { label: 'Simulador "E se...?"', icon: TrendingUp, accent: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' },
  diagnostics: { label: 'Diagnóstico dos Sistemas', icon: Activity, accent: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/35' },
  clima: { label: 'Clima em Tempo Real', icon: CloudSun, accent: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30' },
  mercado: { label: 'Cotações & Juros', icon: Coins, accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' },
  noticias: { label: 'Radar de Notícias', icon: Newspaper, accent: 'text-indigo-400 bg-indigo-500/15 border-indigo-500/30' },
  financas_resumo: { label: 'Resumo Financeiro', icon: Wallet, accent: 'text-purple-400 bg-purple-500/15 border-purple-500/30' },
  produtividade: { label: 'Agenda & Tarefas', icon: CalendarCheck, accent: 'text-amber-400 bg-amber-500/15 border-amber-500/30' }
};

/* ------------------------------------------------------------------ */
/* Componente Principal: BastianStage                                  */
/* ------------------------------------------------------------------ */

export default function BastianStage() {
  const { isOpen, viewType, payload, title, closeStage } = useStageStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeStage();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeStage]);

  if (!isOpen || !viewType) return null;

  const meta = STAGE_META[viewType] || {
    label: 'Visualização Bastian',
    icon: Sparkles,
    accent: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30'
  };
  const HeaderIcon = meta.icon;

  const handleGoTo = (path) => {
    closeStage();
    navigate(path);
  };

  return (
    <aside
      role="dialog"
      aria-label={title || meta.label}
      className="fixed bottom-28 right-4 sm:right-8 z-40 w-[calc(100vw-2rem)] sm:w-[400px] max-h-[72vh] flex flex-col bg-slate-900/95 backdrop-blur-xl border border-white/15 rounded-3xl shadow-2xl shadow-black/60 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      {/* Cabeçalho do Stage */}
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-white/[0.02] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`p-2 rounded-xl border shrink-0 ${meta.accent}`}>
            <HeaderIcon size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">{title || meta.label}</h3>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Bastian Live View
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={closeStage}
          aria-label="Fechar visualização"
          className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors shrink-0"
        >
          <X size={16} />
        </button>
      </div>

      {/* Corpo Dinâmico */}
      <div className="p-5 overflow-y-auto custom-scrollbar">
        {viewType === 'briefing' && <BriefingView data={payload} onNavigate={handleGoTo} />}
        {viewType === 'weekly_review' && <WeeklyReviewView data={payload} onNavigate={handleGoTo} />}
        {viewType === 'day_wrap' && <DayWrapView data={payload} onNavigate={handleGoTo} />}
        {viewType === 'scenario' && <ScenarioView data={payload} />}
        {viewType === 'diagnostics' && <DiagnosticsView />}
        {viewType === 'clima' && <ClimaView data={payload} />}
        {viewType === 'mercado' && <MercadoView data={payload} />}
        {viewType === 'noticias' && <NoticiasView data={payload} />}
        {viewType === 'financas_resumo' && <FinancasResumoView data={payload} onNavigate={handleGoTo} />}
        {viewType === 'produtividade' && <ProdutividadeView data={payload} onNavigate={handleGoTo} />}
      </div>
    </aside>
  );
}