// src/components/finance/BaixaModal.jsx
import React, { useState, useEffect } from 'react';
import { CheckCircle2, X, AlertTriangle, RefreshCw } from 'lucide-react';
import {
  formatCurrency,
  unmaskCurrency,
  getTodayFormatted,
  normalizeDateISO,
  formatDateToBR,
  diffDaysISO,
  parseFaturaDescription,
  attachBaixaMeta
} from '../../utils/financeUtils';
import { labelCls, inputCls } from './financeShared';
import { Money } from './FinancePrimitives';

export default function BaixaModal({ transaction, hideValues, onClose, onConfirm }) {
  const { mainTitle } = parseFaturaDescription(transaction.description, transaction.category);
  const origDate = normalizeDateISO(transaction.date);
  const origAmt = Number(transaction.amount) || 0;
  const isReceita = transaction.type === 'receita';

  const [payDate, setPayDate] = useState(getTodayFormatted());
  const [juros, setJuros] = useState('');
  const [desconto, setDesconto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);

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

  const jurosNum = unmaskCurrency(juros);
  const descontoNum = unmaskCurrency(desconto);
  const finalAmount = Math.max(0, Math.round((origAmt + jurosNum - descontoNum) * 100) / 100);
  const diasAtraso = diffDaysISO(origDate, payDate);

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const teveAlteracao =
        jurosNum > 0 || descontoNum > 0 || payDate !== origDate || motivo.trim().length > 0;

      const baixaMeta = teveAlteracao
        ? {
            origDate,
            origAmt,
            juros: jurosNum,
            desconto: descontoNum,
            motivo: motivo.trim() || undefined
          }
        : null;

      await onConfirm({
        ...transaction,
        amount: finalAmount,
        date: payDate,
        status: 'pago',
        description: attachBaixaMeta(transaction.description, baixaMeta)
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-[100] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar pagamento"
    >
      <form
        onSubmit={handleConfirm}
        className="bg-slate-900 border border-white/10 p-6 sm:p-7 rounded-3xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh] animate-in fade-in zoom-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start mb-5 border-b border-white/10 pb-4">
          <div className="min-w-0 pr-2">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="text-emerald-400 shrink-0" size={20} />
              {isReceita ? 'Confirmar Recebimento' : 'Confirmar Pagamento'}
            </h3>
            <p className="text-xs text-slate-400 mt-1 truncate">{mainTitle}</p>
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

        <div className="space-y-4 overflow-y-auto custom-scrollbar pr-1">
          {/* Resumo original */}
          <div className="grid grid-cols-2 gap-3 bg-black/30 border border-white/5 rounded-2xl p-3.5 text-xs">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Vencimento Original</span>
              <span className="font-mono font-bold text-slate-200 text-sm">{formatDateToBR(origDate)}</span>
            </div>
            <div className="text-right">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Valor Previsto</span>
              <span className="font-mono font-bold text-white text-sm">
                <Money value={origAmt} hide={hideValues} />
              </span>
            </div>
          </div>

          {/* Data efetiva */}
          <div>
            <label htmlFor="baixa-data" className={labelCls}>
              Data Real do {isReceita ? 'Recebimento' : 'Pagamento'}
            </label>
            <input
              id="baixa-data"
              type="date"
              required
              value={payDate}
              onChange={(e) => setPayDate(e.target.value)}
              className={`${inputCls} [color-scheme:dark]`}
            />
            {diasAtraso > 0 && (
              <p className="mt-1.5 text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
                <AlertTriangle size={13} className="shrink-0" />
                {diasAtraso} {diasAtraso === 1 ? 'dia' : 'dias'} após o vencimento original ({formatDateToBR(origDate)}).
              </p>
            )}
          </div>

          {/* Juros/Multa e Desconto/Renegociação */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="baixa-juros"
                className="block text-[11px] font-semibold text-rose-300/90 mb-1.5 uppercase tracking-wide"
              >
                Juros / Multa (+)
              </label>
              <input
                id="baixa-juros"
                type="text"
                inputMode="numeric"
                value={juros}
                onChange={(e) => setJuros(formatCurrency(e.target.value))}
                placeholder="R$ 0,00"
                className={`${inputCls} font-mono placeholder:text-slate-600 focus:ring-rose-500/40`}
              />
            </div>

            <div>
              <label
                htmlFor="baixa-desconto"
                className="block text-[11px] font-semibold text-cyan-300/90 mb-1.5 uppercase tracking-wide"
              >
                Desconto / Reneg. (-)
              </label>
              <input
                id="baixa-desconto"
                type="text"
                inputMode="numeric"
                value={desconto}
                onChange={(e) => setDesconto(formatCurrency(e.target.value))}
                placeholder="R$ 0,00"
                className={`${inputCls} font-mono placeholder:text-slate-600 focus:ring-cyan-500/40`}
              />
            </div>
          </div>

          {/* Observação opcional */}
          <div>
            <label htmlFor="baixa-motivo" className={labelCls}>
              Observação (Opcional)
            </label>
            <input
              id="baixa-motivo"
              type="text"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex: Acordo no cartão, multa de atraso..."
              className={`${inputCls} placeholder:text-slate-600`}
            />
          </div>

          {/* Total Final */}
          <div className="flex justify-between items-center bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-4">
            <span className="text-xs font-bold text-emerald-200 uppercase tracking-wider">
              Valor Efetivo {isReceita ? 'Recebido' : 'Pago'}
            </span>
            <span className="text-xl font-mono font-bold text-emerald-300">
              <Money value={finalAmount} hide={hideValues} />
            </span>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/10 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? <RefreshCw size={15} className="animate-spin" /> : <CheckCircle2 size={16} />}
            {saving ? 'Confirmando...' : 'Confirmar Baixa'}
          </button>
        </div>
      </form>
    </div>
  );
}
