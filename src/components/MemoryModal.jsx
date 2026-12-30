// src/components/MemoryModal.jsx
import React, { useEffect, useState } from 'react';
import { Brain, Plus, Trash2, X, Cloud, HardDrive, Sparkles } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useMemoryStore, MEMORY_CATEGORIES } from '../store/useMemoryStore';
import { useUiStore } from '../store/useUiStore';

const CATEGORY_BADGE = {
  preferencia: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  meta: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  saude: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  financas: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  rotina: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  geral: 'bg-slate-500/20 text-slate-300 border-slate-500/30'
};

export default function MemoryModal() {
  const closeMemoryModal = useUiStore((s) => s.closeMemoryModal);
  const { memories, loading, storageMode, fetchMemories, addMemory, deleteMemory } = useMemoryStore();

  const [content, setContent] = useState('');
  const [category, setCategory] = useState('preferencia');
  const [filterCat, setFilterCat] = useState('todas');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchMemories();
  }, [fetchMemories]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeMemoryModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeMemoryModal]);

  const handleAdd = async (e) => {
    e.preventDefault();
    const clean = content.trim();
    if (!clean || saving) return;

    setSaving(true);
    try {
      const { duplicated } = await addMemory({ content: clean, category });
      setContent('');
      toast.success(duplicated ? 'Esse fato já estava memorizado.' : 'Memória salva no Bastian!');
    } catch (err) {
      toast.error(err?.message || 'Erro ao salvar memória.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteMemory(id);
      toast.success('Memória removida.');
    } catch (err) {
      toast.error(err?.message || 'Erro ao remover memória.');
    }
  };

  const filtered = filterCat === 'todas' ? memories : memories.filter((m) => m.category === filterCat);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Memórias de longo prazo do Bastian"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeMemoryModal();
      }}
    >
      <div className="w-full max-w-xl bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Memória de Longo Prazo
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-cyan-300 border border-slate-700">
                  {memories.length}
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Tudo aqui é lembrado automaticamente pelo Bastian em todas as conversas.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeMemoryModal}
            aria-label="Fechar painel de memórias"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status de sincronização */}
        <div className="px-5 py-2 bg-slate-950/40 border-b border-slate-800/80 flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 text-slate-400">
            {storageMode === 'cloud' ? (
              <>
                <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300/90">Sincronizado na nuvem (Supabase)</span>
              </>
            ) : (
              <>
                <HardDrive className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-300/90">Modo local (rode a migration user_memories para nuvem)</span>
              </>
            )}
          </span>
          <span className="text-slate-500 hidden sm:inline">
            Voz: &ldquo;Bastian, lembra que...&rdquo;
          </span>
        </div>

        {/* Formulário de nova memória */}
        <form onSubmit={handleAdd} className="p-4 border-b border-slate-800 space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Categoria da memória"
              className="sm:w-36 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Ex.: Meta de reserva de emergência é R$ 15.000..."
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />

            <button
              type="submit"
              disabled={!content.trim() || saving}
              className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold text-xs transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              Salvar
            </button>
          </div>
        </form>

        {/* Filtros por categoria */}
        <div className="px-4 py-2.5 border-b border-slate-800/70 flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
          <button
            type="button"
            onClick={() => setFilterCat('todas')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors shrink-0 ${
              filterCat === 'todas'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Todas ({memories.length})
          </button>
          {MEMORY_CATEGORIES.map((c) => {
            const count = memories.filter((m) => m.category === c.id).length;
            if (count === 0) return null;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilterCat(c.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors shrink-0 ${
                  filterCat === c.id
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {c.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Lista de memórias */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
          {loading && memories.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 font-mono">Carregando memórias...</div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Sparkles className="w-7 h-7 text-cyan-500/50 mx-auto" />
              <p className="text-sm text-slate-300 font-medium">Nenhuma memória salva ainda</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Adicione acima, digite <span className="font-mono text-cyan-400">memorizar ...</span> no Ctrl+K ou diga ao Bastian por voz.
              </p>
            </div>
          ) : (
            filtered.map((mem) => {
              const catInfo = MEMORY_CATEGORIES.find((c) => c.id === mem.category) || MEMORY_CATEGORIES[5];
              const badgeCls = CATEGORY_BADGE[mem.category] || CATEGORY_BADGE.geral;
              return (
                <div
                  key={mem.id}
                  className="group flex items-start justify-between gap-3 p-3 rounded-2xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <span className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${badgeCls}`}>
                      {catInfo.label}
                    </span>
                    <p className="text-sm text-slate-200 leading-snug break-words">{mem.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(mem.id)}
                    title="Esquecer esta memória"
                    aria-label={`Esquecer memória: ${mem.content}`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
