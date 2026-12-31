// src/components/finance/StatementImportModal.jsx
import React, { useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  X, Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, Loader2, CheckSquare, Square
} from 'lucide-react';
import {
  parseBankStatement,
  markDuplicateTransactions
} from '../../utils/statementParser';
import { CATEGORIAS_DESPESA, CATEGORIAS_RECEITA } from '../../utils/financeUtils';
import { toBRL } from './financeShared';

export default function StatementImportModal({
  isOpen,
  onClose,
  existingTransactions,
  onAddTransaction
}) {
  const fileInputRef = useRef(null);
  const [filename, setFilename] = useState('');
  const [rows, setRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [parseError, setParseError] = useState('');

  const summary = useMemo(() => {
    const selected = rows.filter((r) => r.selected);
    const duplicates = rows.filter((r) => r.isDuplicate).length;
    const totalDespesas = selected
      .filter((r) => r.type === 'despesa')
      .reduce((acc, r) => acc + Number(r.amount || 0), 0);
    const totalReceitas = selected
      .filter((r) => r.type === 'receita')
      .reduce((acc, r) => acc + Number(r.amount || 0), 0);
    return {
      total: rows.length,
      selectedCount: selected.length,
      duplicates,
      totalDespesas,
      totalReceitas
    };
  }, [rows]);

  if (!isOpen) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParseError('');
    setFilename(file.name);

    try {
      const text = await file.text();
      const parsed = parseBankStatement(text, file.name);
      if (parsed.length === 0) {
        setRows([]);
        setParseError(
          'Nenhuma transação válida encontrada. Verifique se o arquivo é um extrato CSV (com colunas Data, Descrição e Valor) ou OFX/QFX.'
        );
        return;
      }
      const checked = markDuplicateTransactions(parsed, existingTransactions || []);
      setRows(checked);
    } catch (err) {
      setParseError(err?.message || 'Erro ao ler o arquivo selecionado.');
      setRows([]);
    }
  };

  const toggleRow = (id) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r)));
  };

  const updateRowField = (id, field, value) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === 'type') {
          const validCats = value === 'receita' ? CATEGORIAS_RECEITA : CATEGORIAS_DESPESA;
          return {
            ...r,
            type: value,
            category: validCats.includes(r.category) ? r.category : 'Outros'
          };
        }
        return { ...r, [field]: value };
      })
    );
  };

  const selectOnlyNew = () => {
    setRows((prev) => prev.map((r) => ({ ...r, selected: !r.isDuplicate })));
  };

  const toggleSelectAll = () => {
    const allSelected = rows.length > 0 && rows.every((r) => r.selected);
    setRows((prev) => prev.map((r) => ({ ...r, selected: !allSelected })));
  };

  const handleImport = async () => {
    const toImport = rows.filter((r) => r.selected);
    if (toImport.length === 0 || importing) return;

    setImporting(true);
    setProgress({ done: 0, total: toImport.length });
    let imported = 0;

    try {
      for (const item of toImport) {
        await onAddTransaction({
          description: item.description.trim() || 'Lançamento importado',
          amount: Number(item.amount),
          type: item.type,
          category: item.category,
          date: item.date,
          status: 'pago'
        });
        imported += 1;
        setProgress({ done: imported, total: toImport.length });
      }
      toast.success(`${imported} ${imported === 1 ? 'lançamento importado' : 'lançamentos importados'} com sucesso!`);
      setRows([]);
      setFilename('');
      onClose();
    } catch (err) {
      toast.error(err?.message || `Importação interrompida após ${imported} registro(s).`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Importar extrato bancário CSV ou OFX"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-slate-950 border border-white/15 rounded-3xl shadow-2xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-white/[0.03]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">Importar Extrato Bancário (CSV / OFX)</h2>
              <p className="text-[11px] text-slate-400">
                Compatível com Nubank, Inter, Itaú, Bradesco, C6, BTG e qualquer extrato CSV ou OFX.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Fechar importador"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Área de seleção de arquivo */}
        <div className="px-5 py-4 border-b border-white/10 bg-black/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.ofx,.qfx,text/csv,application/x-ofx"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-200 text-xs font-bold transition-all disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            <span>{filename ? `Trocar arquivo (${filename})` : 'Selecionar arquivo .CSV ou .OFX'}</span>
          </button>

          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-300 font-semibold">
                {summary.total} encontrado(s)
              </span>
              {summary.duplicates > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 font-semibold inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> {summary.duplicates} possível(is) duplicata(s)
                </span>
              )}
              <button
                type="button"
                onClick={selectOnlyNew}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-semibold transition-colors"
              >
                Só novos
              </button>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-semibold transition-colors"
              >
                Todos / Nenhum
              </button>
            </div>
          )}
        </div>

        {/* Corpo com preview editável */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 custom-scrollbar">
          {parseError && (
            <div className="mb-4 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {rows.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer py-12 px-6 border-2 border-dashed border-white/15 hover:border-cyan-500/40 rounded-3xl text-center transition-colors"
            >
              <Upload className="w-9 h-9 text-cyan-400/70 mx-auto mb-3" />
              <p className="text-sm font-semibold text-white">Clique para escolher seu extrato bancário</p>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                O Bastian categoriza cada lançamento automaticamente e desmarca possíveis duplicatas já cadastradas no seu Financeiro.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {rows.map((row) => {
                const cats = row.type === 'receita' ? CATEGORIAS_RECEITA : CATEGORIAS_DESPESA;
                return (
                  <div
                    key={row.id}
                    className={`p-3 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center gap-2.5 ${
                      row.selected
                        ? 'bg-white/[0.05] border-white/15'
                        : 'bg-black/30 border-white/5 opacity-55'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleRow(row.id)}
                        aria-label={row.selected ? 'Desmarcar lançamento' : 'Selecionar lançamento'}
                        className="text-cyan-400 hover:text-cyan-300 shrink-0"
                      >
                        {row.selected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-slate-500" />}
                      </button>

                      <span className="text-[11px] font-mono text-slate-400 shrink-0">{row.date}</span>

                      <input
                        type="text"
                        aria-label="Descrição do lançamento"
                        value={row.description}
                        onChange={(e) => updateRowField(row.id, 'description', e.target.value)}
                        className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-cyan-500/50"
                      />

                      {row.isDuplicate && (
                        <span
                          title="Já existe lançamento com mesma data, valor e descrição parecida"
                          className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 shrink-0"
                        >
                          Duplicata
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pl-6 sm:pl-0 shrink-0">
                      <select
                        aria-label="Tipo"
                        value={row.type}
                        onChange={(e) => updateRowField(row.id, 'type', e.target.value)}
                        className={`bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-[11px] font-bold focus:outline-none ${
                          row.type === 'receita' ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        <option value="despesa" className="bg-slate-900">Despesa</option>
                        <option value="receita" className="bg-slate-900">Receita</option>
                      </select>

                      <select
                        aria-label="Categoria"
                        value={row.category}
                        onChange={(e) => updateRowField(row.id, 'category', e.target.value)}
                        className="bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-slate-200 focus:outline-none max-w-[155px]"
                      >
                        {cats.map((c) => (
                          <option key={c} value={c} className="bg-slate-900">
                            {c}
                          </option>
                        ))}
                      </select>

                      <span
                        className={`text-xs font-mono font-bold w-24 text-right ${
                          row.type === 'receita' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.type === 'receita' ? '+' : '-'} {toBRL(row.amount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-4 border-t border-white/10 bg-white/[0.03] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-400 flex flex-wrap items-center gap-3">
            <span>
              Selecionados: <strong className="text-white">{summary.selectedCount}</strong>
            </span>
            {summary.totalReceitas > 0 && (
              <span className="text-emerald-400 font-mono font-semibold">+{toBRL(summary.totalReceitas)}</span>
            )}
            {summary.totalDespesas > 0 && (
              <span className="text-rose-400 font-mono font-semibold">-{toBRL(summary.totalDespesas)}</span>
            )}
          </div>

          <div className="flex items-center gap-2.5 justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition-colors disabled:opacity-40"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={importing || summary.selectedCount === 0}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg disabled:opacity-50 transition-all"
            >
              {importing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Importando {progress.done}/{progress.total}...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Importar {summary.selectedCount} lançamento(s)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
