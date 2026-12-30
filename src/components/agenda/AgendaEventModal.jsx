// src/components/agenda/AgendaEventModal.jsx
import React from 'react';
import { format, parseISO } from 'date-fns';
import { X, Clock, RefreshCw, Tag } from 'lucide-react';
import { EVENT_CATEGORIES, MAX_RECORRENCIAS, somarUmaHora } from './agendaHelpers';

export default function AgendaEventModal({
  editingId,
  newItem,
  setNewItem,
  formError,
  setFormError,
  isSubmitting,
  isRecurring,
  setIsRecurring,
  recurrenceType,
  setRecurrenceType,
  recurrenceEndDate,
  setRecurrenceEndDate,
  recorrencia,
  onSubmit,
  onClose
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-[100] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingId ? 'Editar compromisso' : 'Novo compromisso'}
    >
      <div className="bg-[#1e2330] w-full max-w-md sm:rounded-3xl rounded-t-3xl shadow-2xl flex flex-col animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-200 border border-white/10 max-h-[90vh]">
        <div className="flex justify-between items-center px-4 py-3.5 border-b border-white/5 bg-[#171b26] sm:rounded-t-3xl rounded-t-3xl shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition-colors"
          >
            <X size={22} />
          </button>
          <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
            {editingId ? 'Editar Compromisso' : 'Novo Compromisso'}
          </span>
          <button
            type="submit"
            disabled={isSubmitting || !newItem.title.trim()}
            className="bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white px-5 py-2 rounded-full text-xs sm:text-sm font-bold transition-all shadow-md active:scale-95"
          >
            {isSubmitting ? 'Salvando...' : 'Salvar'}
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 pb-10 custom-scrollbar">
          {formError && (
            <div
              role="alert"
              className="text-xs font-semibold text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2"
            >
              {formError}
            </div>
          )}

          <div>
            <input
              autoFocus
              required
              type="text"
              aria-label="Título"
              value={newItem.title}
              onChange={(e) => {
                setNewItem({ ...newItem, title: e.target.value });
                setFormError('');
              }}
              className="w-full bg-transparent border-b border-white/10 focus:border-cyan-500 text-xl sm:text-2xl font-bold text-white placeholder:text-slate-500 pb-2.5 outline-none transition-colors"
              placeholder="Adicionar título..."
            />
          </div>

          <div className="flex items-start gap-4">
            <Clock className="text-cyan-400 mt-2.5 shrink-0" size={22} />
            <div className="flex-1 space-y-3">
              <div>
                <label htmlFor="ag-data" className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Data
                </label>
                <input
                  id="ag-data"
                  required
                  type="date"
                  value={newItem.date}
                  onChange={(e) => setNewItem({ ...newItem, date: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 hover:border-white/20 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 [color-scheme:dark] transition-all cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ag-hora" className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Início (Opcional)
                  </label>
                  <input
                    id="ag-hora"
                    type="time"
                    value={newItem.time}
                    onChange={(e) => {
                      const novoInicio = e.target.value;
                      setFormError('');
                      setNewItem((prev) => ({
                        ...prev,
                        time: novoInicio,
                        end_time: !novoInicio
                          ? ''
                          : !prev.end_time || prev.end_time <= novoInicio
                            ? somarUmaHora(novoInicio)
                            : prev.end_time
                      }));
                    }}
                    className="w-full bg-black/40 border border-white/10 hover:border-white/20 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 [color-scheme:dark] transition-all cursor-pointer"
                  />
                </div>

                <div>
                  <label htmlFor="ag-hora-fim" className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Término (Opcional)
                  </label>
                  <input
                    id="ag-hora-fim"
                    type="time"
                    min={newItem.time || undefined}
                    disabled={!newItem.time}
                    value={newItem.end_time}
                    onChange={(e) => {
                      setFormError('');
                      setNewItem({ ...newItem, end_time: e.target.value });
                    }}
                    className="w-full bg-black/40 border border-white/10 hover:border-white/20 disabled:opacity-40 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 [color-scheme:dark] transition-all cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>

          {!editingId && (
            <div className="flex items-start gap-4">
              <RefreshCw className="text-cyan-400 mt-1 shrink-0" size={22} />
              <div className="flex-1 flex flex-col gap-3">
                <label className="flex items-center gap-2.5 text-sm font-medium text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => {
                      setIsRecurring(e.target.checked);
                      setFormError('');
                    }}
                    className="w-4 h-4 rounded border-white/20 bg-black/40 text-cyan-500 focus:ring-cyan-500/50 cursor-pointer"
                  />
                  Repetir este compromisso
                </label>

                {isRecurring && (
                  <div className="flex flex-col gap-3 p-3.5 bg-black/20 rounded-xl border border-white/5 animate-in fade-in zoom-in-95 duration-200">
                    <div className="flex flex-col sm:flex-row gap-3">
                      <div className="flex-1">
                        <label htmlFor="ag-freq" className="block text-[10px] text-slate-400 font-bold uppercase mb-1">
                          Frequência
                        </label>
                        <select
                          id="ag-freq"
                          value={recurrenceType}
                          onChange={(e) => setRecurrenceType(e.target.value)}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-2.5 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
                        >
                          <option value="daily" className="bg-slate-900">
                            Diariamente
                          </option>
                          <option value="weekly" className="bg-slate-900">
                            Semanalmente
                          </option>
                          <option value="monthly" className="bg-slate-900">
                            Mensalmente
                          </option>
                        </select>
                      </div>

                      <div className="flex-1">
                        <label htmlFor="ag-fim" className="block text-[10px] text-slate-400 font-bold uppercase mb-1">
                          Até quando?
                        </label>
                        <input
                          id="ag-fim"
                          required={isRecurring}
                          type="date"
                          min={newItem.date}
                          value={recurrenceEndDate}
                          onChange={(e) => {
                            setRecurrenceEndDate(e.target.value);
                            setFormError('');
                          }}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-2.5 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 [color-scheme:dark] cursor-pointer"
                        />
                      </div>
                    </div>

                    {recorrencia && (
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {recorrencia.datas.length === 0
                          ? 'A data final precisa ser igual ou posterior à data inicial.'
                          : `Serão criados ${recorrencia.datas.length} compromissos${
                              recorrencia.truncado
                                ? `, limitados a ${MAX_RECORRENCIAS} (o último será em ${format(parseISO(recorrencia.datas[recorrencia.datas.length - 1]), 'dd/MM/yyyy')}). Escolha uma data final mais próxima para cobrir só o período desejado.`
                                : '.'
                            }`}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-4">
            <Tag className="text-cyan-400 shrink-0" size={22} />
            <div className="flex-1">
              <label htmlFor="ag-categoria" className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Categoria
              </label>
              <select
                id="ag-categoria"
                value={newItem.category}
                onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                className="w-full bg-black/40 border border-white/10 hover:border-white/20 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer transition-all"
              >
                {Object.entries(EVENT_CATEGORIES).map(([key, cfg]) => (
                  <option key={key} value={key} className="bg-slate-900">
                    {cfg.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
