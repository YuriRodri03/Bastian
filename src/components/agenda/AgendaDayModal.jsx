// src/components/agenda/AgendaDayModal.jsx
import React from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Calendar as CalendarIcon,
  CheckSquare,
  Plus,
  X,
  Clock,
  Edit2,
  CheckCircle2,
  Check,
  Wallet,
  ExternalLink
} from 'lucide-react';
import { getCategoryStyle, tituloTransacao } from './agendaHelpers';
import { DeleteButton } from './AgendaPrimitives';
import { buildGoogleCalendarTemplateUrl } from '../../services/googleCalendarService';

export default function AgendaDayModal({
  date,
  isFinanceOnly,
  eventosModal,
  tarefasModal,
  transacoesModal,
  resumoCaixaModal,
  confirmDeleteId,
  editingInboxId,
  setEditingInboxId,
  editInboxTitle,
  setEditInboxTitle,
  onClose,
  onSwitchToAllFocus,
  onScheduleNewOnDate,
  onToggleEvent,
  onEditEvent,
  onDeleteEvent,
  onToggleInbox,
  onStartEditInbox,
  onSaveEditInbox,
  onDeleteInbox,
  onToggleTransaction,
  onOpenInboxForDate,
  onOpenDayViewForDate,
  triggerSafeDelete,
  runAction
}) {
  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isFinanceOnly ? 'Caixa do dia' : 'Detalhes do dia'}
    >
      <div
        className="bg-slate-900 border border-white/10 p-5 sm:p-7 rounded-3xl w-full max-w-lg shadow-2xl flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start mb-5 border-b border-white/10 pb-4">
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-white capitalize">
              {format(date, "EEEE, d 'de' MMMM", { locale: ptBR })}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 font-medium">
              {isFinanceOnly
                ? 'Detalhamento completo de receitas e despesas do dia'
                : 'Resumo completo de compromissos, tarefas e caixa'}
            </p>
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

        <div className="flex-1 overflow-y-auto space-y-6 custom-scrollbar pr-2">
          {/* Compromissos (oculto quando foco é só Caixa) */}
          {!isFinanceOnly && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold uppercase tracking-widest text-cyan-400 flex items-center gap-2">
                  <CalendarIcon size={14} /> Compromissos
                </h4>
                <button
                  type="button"
                  onClick={() => onScheduleNewOnDate(date)}
                  className="text-[11px] font-bold text-cyan-300 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                >
                  <Plus size={12} /> Agendar neste dia
                </button>
              </div>

              {eventosModal.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 font-medium bg-black/20 p-4 rounded-2xl border border-white/5 text-center">
                  Nenhum evento agendado.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {eventosModal.map((evento) => {
                    const style = getCategoryStyle(evento.category);
                    const confirmKey = `ev-${evento.id}`;
                    const isConfirming = confirmDeleteId === confirmKey;
                    const concluido = Boolean(evento.is_completed);

                    return (
                      <div
                        key={evento.id}
                        className={`border p-4 rounded-2xl flex flex-col gap-2 transition-colors ${style.card} ${
                          concluido ? 'opacity-60' : ''
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="overflow-hidden">
                            <span
                              className={`text-sm sm:text-base font-bold text-slate-100 block truncate ${
                                concluido ? 'line-through' : ''
                              }`}
                            >
                              {evento.title}
                            </span>
                            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider bg-black/30 px-2 py-0.5 rounded-md mt-1 inline-block">
                              {style.label}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {evento.time && (
                              <span className="text-xs font-bold font-mono text-cyan-300 bg-black/40 px-2.5 py-1 rounded-lg mr-1">
                                <Clock size={12} className="inline mr-1 pb-0.5" />
                                {evento.time.substring(0, 5)}
                                {evento.end_time ? ` – ${evento.end_time.substring(0, 5)}` : ''}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => runAction(() => onToggleEvent(evento.id, concluido))}
                              className={`p-2 rounded-xl transition-colors ${
                                concluido
                                  ? 'text-emerald-300 bg-emerald-500/15'
                                  : 'text-slate-300 hover:text-emerald-300 hover:bg-white/10'
                              }`}
                              title={concluido ? 'Reabrir compromisso' : 'Marcar como concluído'}
                              aria-label={concluido ? 'Reabrir compromisso' : 'Marcar como concluído'}
                            >
                              <CheckCircle2 size={15} />
                            </button>
                            <a
                              href={buildGoogleCalendarTemplateUrl(evento)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 text-slate-300 hover:text-cyan-300 hover:bg-white/10 rounded-xl transition-colors"
                              title="Abrir / Adicionar no Google Calendar"
                              aria-label="Adicionar evento ao Google Calendar"
                            >
                              <ExternalLink size={15} />
                            </a>
                            <button
                              type="button"
                              onClick={() => onEditEvent(evento)}
                              className="p-2 text-slate-300 hover:text-cyan-300 hover:bg-white/10 rounded-xl transition-colors"
                              title="Editar evento"
                              aria-label="Editar evento"
                            >
                              <Edit2 size={15} />
                            </button>
                            <DeleteButton
                              confirming={isConfirming}
                              onClick={() => triggerSafeDelete(confirmKey, () => onDeleteEvent(evento.id))}
                              title="Excluir evento"
                              iconSize={15}
                              className="p-2 rounded-xl text-[11px]"
                              confirmClassName="bg-rose-500 text-white px-2.5 animate-pulse"
                              idleClassName="text-slate-300 hover:text-rose-400 hover:bg-rose-500/20"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tarefas do dia (oculto quando foco é só Caixa) */}
          {!isFinanceOnly && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-3 flex items-center gap-2">
                <CheckSquare size={14} /> Tarefas do Dia
              </h4>
              {tarefasModal.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 font-medium bg-black/20 p-4 rounded-2xl border border-white/5 text-center">
                  Nenhuma tarefa vinculada a esta data.
                </p>
              ) : (
                <div className="space-y-2">
                  {tarefasModal.map((task) => {
                    const isEditingModalTask = editingInboxId === task.id;
                    const confirmModalTaskKey = `modal-inbox-${task.id}`;
                    const isConfirmingModalTask = confirmDeleteId === confirmModalTaskKey;

                    return (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-white/5 border border-white/10"
                      >
                        {isEditingModalTask ? (
                          <div className="flex items-center gap-2 w-full">
                            <input
                              autoFocus
                              type="text"
                              aria-label="Título da tarefa"
                              value={editInboxTitle}
                              onChange={(e) => setEditInboxTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') onSaveEditInbox(task.id, { mantemData: true });
                                if (e.key === 'Escape') setEditingInboxId(null);
                              }}
                              className="flex-1 bg-black/60 border border-cyan-500/40 rounded-xl px-3 py-1.5 text-base sm:text-sm text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => onSaveEditInbox(task.id, { mantemData: true })}
                              aria-label="Salvar tarefa"
                              className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold"
                            >
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingInboxId(null)}
                              aria-label="Cancelar edição"
                              className="p-1.5 bg-white/5 text-slate-400 hover:text-white rounded-xl"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <input
                                type="checkbox"
                                aria-label={`Concluir "${task.title}"`}
                                checked={Boolean(task.completed)}
                                onChange={() => runAction(() => onToggleInbox(task.id, task.completed))}
                                className="w-4 h-4 rounded border-white/20 bg-black/40 text-cyan-500 cursor-pointer shrink-0"
                              />
                              <span
                                className={`text-sm font-medium truncate ${
                                  task.completed ? 'line-through text-slate-500' : 'text-slate-200'
                                }`}
                              >
                                {task.title}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => onStartEditInbox(task)}
                                className="p-1.5 text-slate-400 hover:text-cyan-400 rounded-lg hover:bg-white/10 transition-colors"
                                title="Editar tarefa"
                                aria-label="Editar tarefa"
                              >
                                <Edit2 size={14} />
                              </button>
                              <DeleteButton
                                confirming={isConfirmingModalTask}
                                onClick={() => triggerSafeDelete(confirmModalTaskKey, () => onDeleteInbox(task.id))}
                                title="Excluir tarefa"
                                confirmLabel="Apagar?"
                                iconSize={14}
                                className="p-1.5 rounded-lg text-[10px]"
                                confirmClassName="bg-rose-500 text-white px-2"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Caixa do dia */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-3 flex items-center gap-2">
              <Wallet size={14} /> Caixa do Dia ({transacoesModal.length})
            </h4>

            {transacoesModal.length > 0 && (
              <div className="grid grid-cols-3 gap-2 mb-3 bg-black/30 border border-white/10 rounded-2xl p-3 text-center">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Receitas</div>
                  <div className="font-mono text-xs sm:text-sm font-bold text-emerald-400 mt-0.5">
                    + R$ {resumoCaixaModal.receitas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div className="border-x border-white/10">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Despesas</div>
                  <div className="font-mono text-xs sm:text-sm font-bold text-rose-400 mt-0.5">
                    - R$ {resumoCaixaModal.despesas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Saldo do dia</div>
                  <div
                    className={`font-mono text-xs sm:text-sm font-bold mt-0.5 ${
                      resumoCaixaModal.saldo >= 0 ? 'text-cyan-300' : 'text-rose-400'
                    }`}
                  >
                    {resumoCaixaModal.saldo >= 0 ? '+' : '-'} R${' '}
                    {Math.abs(resumoCaixaModal.saldo).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
            )}

            {transacoesModal.length === 0 ? (
              <p className="text-xs sm:text-sm text-slate-500 font-medium bg-black/20 p-4 rounded-2xl border border-white/5 text-center">
                Nenhuma movimentação financeira.
              </p>
            ) : (
              <div className="space-y-2.5">
                {transacoesModal.map((transacao) => {
                  const isDespesa = transacao.type === 'despesa';
                  const isPendente = (transacao.status || 'pago') === 'pendente';
                  return (
                    <div
                      key={transacao.id}
                      className={`p-4 rounded-2xl border flex justify-between items-center gap-3 ${
                        isDespesa
                          ? 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                          : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <span className="text-sm font-bold block truncate">{tituloTransacao(transacao)}</span>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] font-bold uppercase opacity-70 tracking-wider">
                            {transacao.category}
                          </span>
                          {isPendente && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              Pendente
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-sm sm:text-base">
                          {isDespesa ? '-' : '+'} R${' '}
                          {Number(transacao.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                        {isPendente && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() => onToggleTransaction(transacao.id), 'Não foi possível dar baixa.')
                            }
                            title="Dar baixa rápida"
                            aria-label="Dar baixa rápida"
                            className="p-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 rounded-lg border border-emerald-500/30 transition-colors"
                          >
                            <CheckCircle2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/10 flex justify-between gap-3">
          {isFinanceOnly ? (
            <>
              <button
                type="button"
                onClick={onSwitchToAllFocus}
                className="flex-1 px-4 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 text-xs sm:text-sm font-bold rounded-xl transition-colors"
              >
                Ver Dia Completo
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-xs sm:text-sm font-bold rounded-xl transition-colors"
              >
                Fechar
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenInboxForDate(date)}
                className="flex-1 px-4 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 text-xs sm:text-sm font-bold rounded-xl transition-colors"
              >
                Ir para o Inbox do Dia
              </button>
              <button
                type="button"
                onClick={() => onOpenDayViewForDate(date)}
                className="flex-1 px-4 py-2.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-xs sm:text-sm font-bold rounded-xl transition-colors"
              >
                Abrir Visão Diária
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
