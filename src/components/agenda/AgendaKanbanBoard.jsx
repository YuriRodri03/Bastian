// src/components/agenda/AgendaKanbanBoard.jsx
import React from 'react';
import { Plus, Edit2, Check, ArrowLeft, ArrowRight } from 'lucide-react';
import { KANBAN_COLUMNS, norm } from './agendaHelpers';
import { DeleteButton } from './AgendaPrimitives';

export default function AgendaKanbanBoard({
  kanbanTasks,
  query,
  dragOverCol,
  setDragOverCol,
  confirmDeleteId,
  editingKanbanId,
  setEditingKanbanId,
  editKanbanTitle,
  setEditKanbanTitle,
  addingKanbanCol,
  setAddingKanbanCol,
  newKanbanTitle,
  setNewKanbanTitle,
  onMoveTask,
  onDeleteTask,
  onStartEdit,
  onSaveEdit,
  onAddSubmit,
  triggerSafeDelete,
  runAction
}) {
  return (
    <div className="h-[720px] flex gap-5 sm:gap-6 overflow-x-auto pb-4 custom-scrollbar snap-x snap-mandatory mt-2">
      {KANBAN_COLUMNS.map((column) => {
        const colTasks = (kanbanTasks || []).filter(
          (t) => t.status === column.id && (!query || norm(t.title).includes(query))
        );

        return (
          <div
            key={column.id}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragOverCol !== column.id) setDragOverCol(column.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setDragOverCol(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverCol(null);
              const taskId = e.dataTransfer.getData('taskId');
              if (taskId) runAction(() => onMoveTask(taskId, column.id), 'Não foi possível mover o cartão.');
            }}
            className={`min-w-[85vw] sm:min-w-[350px] flex-1 bg-gradient-to-b from-white/10 to-white/5 border border-white/10 rounded-3xl p-5 flex flex-col max-h-full backdrop-blur-xl snap-center transition-shadow ${
              dragOverCol === column.id ? 'ring-2 ring-cyan-400/50' : ''
            }`}
          >
            <div className={`flex justify-between items-center mb-5 pb-4 border-b ${column.border}`}>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <div className={`w-2.5 h-2.5 rounded-full ${column.color} shadow-[0_0_10px_currentColor]`}></div>
                {column.label}
              </h3>
              <span className="bg-black/40 border border-white/10 text-slate-300 text-xs px-2.5 py-1 rounded-lg font-bold">
                {colTasks.length}
              </span>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto custom-scrollbar pr-1">
              {colTasks.map((task) => {
                const confirmKey = `kb-${task.id}`;
                const isConfirming = confirmDeleteId === confirmKey;
                const isEditingCard = editingKanbanId === task.id;

                return (
                  <div
                    key={task.id}
                    draggable={!isEditingCard}
                    onDragStart={(e) => {
                      if (isEditingCard) return;
                      e.dataTransfer.setData('taskId', String(task.id));
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    className={`bg-black/40 border p-4 rounded-2xl shadow-lg transition-all flex flex-col gap-3 ${
                      isEditingCard
                        ? 'border-cyan-500/50'
                        : 'border-white/10 cursor-grab active:cursor-grabbing hover:border-white/20 hover:bg-white/5'
                    }`}
                  >
                    {isEditingCard ? (
                      <div className="flex flex-col gap-2.5">
                        <input
                          autoFocus
                          type="text"
                          aria-label="Título do cartão"
                          value={editKanbanTitle}
                          onChange={(e) => setEditKanbanTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') onSaveEdit(task.id);
                            if (e.key === 'Escape') setEditingKanbanId(null);
                          }}
                          className="w-full bg-black/60 border border-cyan-500/40 rounded-xl p-2.5 text-base sm:text-sm text-white focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingKanbanId(null)}
                            className="px-3 py-1 rounded-lg text-xs font-bold text-slate-400 hover:text-white bg-white/5"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveEdit(task.id)}
                            className="px-3 py-1 rounded-lg text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white flex items-center gap-1"
                          >
                            <Check size={13} /> Salvar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between items-start gap-2">
                          <h4
                            onDoubleClick={() => onStartEdit(task)}
                            className="text-slate-200 text-sm font-bold leading-relaxed break-words flex-1"
                          >
                            {task.title}
                          </h4>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onStartEdit(task)}
                              title="Editar cartão"
                              aria-label="Editar cartão"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors"
                            >
                              <Edit2 size={14} />
                            </button>
                            <DeleteButton
                              confirming={isConfirming}
                              onClick={() => triggerSafeDelete(confirmKey, () => onDeleteTask(task.id))}
                              title="Excluir cartão"
                              confirmLabel="Apagar?"
                              iconSize={14}
                              className="p-1.5 rounded-lg text-[10px]"
                              confirmClassName="bg-rose-500 text-white px-2 animate-pulse"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-white/5">
                          {column.prev && (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(() => onMoveTask(task.id, column.prev), 'Não foi possível mover o cartão.')
                              }
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white text-[10px] font-bold transition-colors"
                            >
                              <ArrowLeft size={12} /> Voltar
                            </button>
                          )}
                          {column.next && (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(() => onMoveTask(task.id, column.next), 'Não foi possível mover o cartão.')
                              }
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/20 text-[10px] font-bold transition-colors"
                            >
                              Avançar <ArrowRight size={12} />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {addingKanbanCol === column.id ? (
              <form
                onSubmit={(e) => onAddSubmit(e, column.id)}
                className="mt-4 bg-black/40 p-3 rounded-2xl border border-cyan-500/30 space-y-2.5"
              >
                <input
                  autoFocus
                  type="text"
                  aria-label="Título do novo cartão"
                  value={newKanbanTitle}
                  onChange={(e) => setNewKanbanTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setAddingKanbanCol(null);
                  }}
                  placeholder="Título do cartão..."
                  className="w-full bg-white/5 border border-white/10 rounded-xl p-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-cyan-500"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAddingKanbanCol(null);
                      setNewKanbanTitle('');
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-400 hover:text-white hover:bg-white/5"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!newKanbanTitle.trim()}
                    className="px-4 py-1.5 rounded-lg text-xs font-bold bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white"
                  >
                    Adicionar
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAddingKanbanCol(column.id);
                  setNewKanbanTitle('');
                }}
                className="mt-4 flex items-center justify-center gap-2 text-xs font-bold text-slate-400 hover:text-white py-3.5 bg-black/20 hover:bg-white/10 border border-white/5 hover:border-white/20 rounded-2xl w-full transition-all"
              >
                <Plus size={16} /> Adicionar Cartão
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
