// src/components/finance/TransactionRow.jsx
import React from 'react';
import { Tag, AlertTriangle, Eye, CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import {
  getCategoryIcon,
  getTodayFormatted,
  normalizeDateISO,
  formatDateToBR,
  diffDaysISO,
  parseFaturaDescription
} from '../../utils/financeUtils';
import { toBRL } from './financeShared';
import { Money } from './FinancePrimitives';

export default function TransactionRow({
  t,
  hideValues,
  isConfirmingDelete,
  onEdit,
  onRequestBaixa,
  onDelete,
  onOpenFatura
}) {
  const isPendente = (t.status || 'pago') === 'pendente';
  const isReceita = t.type === 'receita';
  const isRendimentoCarteira = t.category === 'Rendimento de Investimento';
  const isRendimentoCaixa = t.category === 'Rendimento em Caixa (CDI)';
  const { isFaturaCartao, mainTitle, items, baixa } = parseFaturaDescription(t.description, t.category);

  const diasVencido = isPendente ? diffDaysISO(normalizeDateISO(t.date), getTodayFormatted()) : 0;
  const isAtrasada = isPendente && diasVencido > 0;
  const diasAtrasoNoPagamento = baixa?.origDate ? diffDaysISO(baixa.origDate, normalizeDateISO(t.date)) : 0;

  return (
    <div
      className={`group flex flex-col sm:flex-row sm:justify-between sm:items-center p-3 sm:p-4 bg-black/20 border rounded-xl sm:rounded-2xl transition-all duration-200 hover:shadow-lg ${
        isAtrasada
          ? 'border-rose-500/35 hover:border-rose-500/60 bg-rose-500/5'
          : isPendente
            ? 'border-amber-500/20 hover:border-amber-500/40 hover:bg-amber-500/5'
            : 'border-white/5 hover:border-white/10 hover:bg-white/5'
      }`}
    >
      <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
        <div
          className={`p-2.5 sm:p-3 rounded-lg sm:rounded-xl border flex items-center justify-center shadow-inner shrink-0 ${
            isAtrasada
              ? 'bg-rose-500/15 border-rose-500/30'
              : isPendente
                ? 'bg-amber-500/10 border-amber-500/20'
                : isReceita
                  ? 'bg-emerald-500/10 border-emerald-500/20'
                  : 'bg-rose-500/10 border-rose-500/20'
          }`}
        >
          {getCategoryIcon(t.category)}
        </div>

        <div className="flex-1 min-w-0 overflow-hidden">
          <div className="text-sm font-bold text-slate-100 group-hover:text-white transition-colors truncate">
            {mainTitle}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 mt-1 flex-wrap">
            <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-md bg-white/5 text-slate-400 border border-white/10 truncate max-w-[175px] sm:max-w-none">
              <Tag size={9} className="shrink-0" /> <span className="truncate">{t.category}</span>
            </span>

            {isRendimentoCarteira && (
              <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Direto na Carteira
              </span>
            )}

            {isRendimentoCaixa && (
              <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Direto no Caixa
              </span>
            )}

            {isAtrasada && (
              <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/40">
                <AlertTriangle size={10} /> Atrasada ({diasVencido}d)
              </span>
            )}

            {isPendente && !isAtrasada && (
              <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/20 animate-pulse">
                {isReceita ? 'A Receber' : 'A Pagar'}
              </span>
            )}

            {!isPendente && diasAtrasoNoPagamento > 0 && (
              <span className="text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/25">
                Venc. {formatDateToBR(baixa.origDate).slice(0, 5)} ({diasAtrasoNoPagamento}d atraso)
              </span>
            )}

            {!isPendente && baixa?.juros > 0 && (
              <span className="text-[9px] sm:text-[10px] font-mono font-bold px-1.5 sm:px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30">
                + {hideValues ? 'R$ •••' : toBRL(baixa.juros)} juros
              </span>
            )}

            {!isPendente && baixa?.desconto > 0 && (
              <span className="text-[9px] sm:text-[10px] font-mono font-bold px-1.5 sm:px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                - {hideValues ? 'R$ •••' : toBRL(baixa.desconto)} reneg.
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 w-full sm:w-auto mt-3 sm:mt-0 pt-3 sm:pt-0 border-t border-white/5 sm:border-0 shrink-0">
        <div
          className={`font-mono font-bold text-base sm:text-lg tracking-tight ${
            isAtrasada
              ? 'text-rose-400'
              : isPendente
                ? 'text-amber-400/80'
                : isReceita
                  ? 'text-emerald-400'
                  : 'text-slate-200'
          }`}
        >
          <Money value={t.amount} prefix={isReceita ? '+ ' : '- '} hide={hideValues} />
        </div>

        <div className="flex items-center gap-1">
          {isFaturaCartao && (
            <button
              type="button"
              onClick={() => onOpenFatura(t, items)}
              className="flex items-center gap-1 p-1.5 sm:p-2 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all text-[10px] font-bold uppercase tracking-widest border border-indigo-500/20"
              title="Ver Fatura"
              aria-label="Ver fatura"
            >
              <Eye size={14} />
              <span className="hidden sm:inline">Fatura</span>
            </button>
          )}

          {isPendente && (
            <button
              type="button"
              onClick={() => onRequestBaixa(t)}
              title="Dar Baixa (com data, juros ou renegociação)"
              aria-label="Dar baixa"
              className="flex items-center justify-center p-1.5 sm:p-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg transition-all border border-emerald-500/20"
            >
              <CheckCircle2 size={16} />
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(t)}
            title="Editar"
            aria-label="Editar"
            className="text-slate-400 hover:text-indigo-400 p-1.5 sm:p-2 rounded-lg hover:bg-indigo-500/10 transition-all"
          >
            <Pencil size={16} />
          </button>

          <button
            type="button"
            onClick={() => onDelete(t.id)}
            title={isConfirmingDelete ? 'Clique novamente para excluir' : 'Excluir'}
            aria-label={isConfirmingDelete ? 'Confirmar exclusão' : 'Excluir'}
            className={`p-1.5 sm:p-2 rounded-lg transition-all flex items-center gap-1 text-[11px] font-bold ${
              isConfirmingDelete
                ? 'bg-rose-500 text-white px-2.5 animate-pulse shadow-lg shadow-rose-500/30'
                : 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/10'
            }`}
          >
            <Trash2 size={16} />
            {isConfirmingDelete && <span>Confirmar?</span>}
          </button>
        </div>
      </div>
    </div>
  );
}
