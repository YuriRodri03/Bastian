// src/components/finance/FaturaModal.jsx
import React, { useEffect } from 'react';
import { CreditCard, X } from 'lucide-react';
import { formatDateToBR, parseFaturaDescription } from '../../utils/financeUtils';
import { sumCents } from './financeShared';
import { Money } from './FinancePrimitives';

export default function FaturaModal({ transaction, items, hideValues, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const { mainTitle, baixa } = parseFaturaDescription(transaction.description, transaction.category);
  const somaItens = sumCents(items) / 100;
  const difSoma = items.length > 0 ? Number(transaction.amount) - somaItens : 0;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-[100] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Detalhes da fatura"
    >
      <div
        className="bg-slate-900 border border-white/10 p-6 sm:p-8 rounded-3xl w-full max-w-md shadow-2xl flex flex-col max-h-[85vh] animate-in fade-in zoom-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start mb-6 border-b border-white/10 pb-4 shrink-0">
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <CreditCard className="text-indigo-400" size={20} />
              Detalhes da Fatura
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 font-medium">{mainTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-3">
          {items.length === 0 ? (
            <div className="flex justify-between items-center bg-white/5 border border-white/5 p-4 rounded-xl">
              <span className="text-sm font-semibold text-slate-300">{mainTitle} (Valor fechado)</span>
              <span className="text-sm font-mono font-bold text-cyan-400">
                <Money value={transaction.amount} hide={hideValues} />
              </span>
            </div>
          ) : (
            items.map((item, idx) => (
              <div
                key={item.id ?? idx}
                className="flex justify-between items-center bg-white/5 border border-white/5 p-3.5 rounded-xl"
              >
                <span className="text-sm font-semibold text-slate-200">{item.nome}</span>
                <span className="text-sm font-mono font-bold text-cyan-400">
                  <Money value={item.valor} hide={hideValues} />
                </span>
              </div>
            ))
          )}

          {/* Resumo de juros, multa ou renegociação aplicada na fatura */}
          {(baixa || Math.abs(difSoma) > 0.01) && (
            <div className="mt-3 p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-1.5 text-xs">
              {baixa?.origDate && (
                <div className="flex justify-between text-slate-400">
                  <span>Vencimento original:</span>
                  <span className="font-mono text-slate-200">{formatDateToBR(baixa.origDate)}</span>
                </div>
              )}
              {baixa?.origAmt != null && (
                <div className="flex justify-between text-slate-400">
                  <span>Valor original:</span>
                  <span className="font-mono text-slate-200">
                    <Money value={baixa.origAmt} hide={hideValues} />
                  </span>
                </div>
              )}
              {baixa?.juros > 0 && (
                <div className="flex justify-between text-rose-300 font-semibold">
                  <span>Juros / Multa:</span>
                  <span className="font-mono">
                    + <Money value={baixa.juros} hide={hideValues} />
                  </span>
                </div>
              )}
              {baixa?.desconto > 0 && (
                <div className="flex justify-between text-cyan-300 font-semibold">
                  <span>Desconto / Renegociação:</span>
                  <span className="font-mono">
                    - <Money value={baixa.desconto} hide={hideValues} />
                  </span>
                </div>
              )}
              {!baixa && Math.abs(difSoma) > 0.01 && (
                <div className="flex justify-between text-amber-300 font-semibold">
                  <span>Ajuste / Renegociação sobre itens:</span>
                  <span className="font-mono">
                    {difSoma > 0 ? '+ ' : ''}
                    <Money value={difSoma} hide={hideValues} />
                  </span>
                </div>
              )}
              {baixa?.motivo && (
                <p className="text-[11px] text-slate-400 pt-1 border-t border-white/5 italic">&ldquo;{baixa.motivo}&rdquo;</p>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 pt-5 border-t border-white/10 flex justify-between items-center shrink-0">
          <span className="text-sm font-bold text-slate-400 uppercase tracking-widest">Total Pago / Consolidado</span>
          <span className="text-xl sm:text-2xl font-mono font-bold text-white">
            <Money value={transaction.amount} hide={hideValues} />
          </span>
        </div>
      </div>
    </div>
  );
}
