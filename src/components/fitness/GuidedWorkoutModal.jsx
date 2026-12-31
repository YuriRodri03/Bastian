// src/components/fitness/GuidedWorkoutModal.jsx
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  X, Timer, CheckCircle2, Dumbbell, FastForward, Plus, Save, Play
} from 'lucide-react';
import {
  useWorkoutLoadStore,
  parseSetsCount,
  getLastLoggedLoad
} from '../../store/useWorkoutLoadStore';
import { prepararAudio, playRestBeep } from './treinoHelpers';

const REST_PRESETS = [45, 60, 90, 120];

const formatClock = (totalSeconds) => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function GuidedWorkoutModal({
  ficha,
  onClose,
  onCompleteWorkout,
  onUpdateFichaLoads
}) {
  const sessions = useWorkoutLoadStore((s) => s.sessions);
  const logWorkoutSession = useWorkoutLoadStore((s) => s.logWorkoutSession);

  const [elapsedSec, setElapsedSec] = useState(0);
  const [restPreset, setRestPreset] = useState(60);
  const [restRemaining, setRestRemaining] = useState(0);
  const [syncFichaLoads, setSyncFichaLoads] = useState(true);
  const [saving, setSaving] = useState(false);

  // Estado por exercício: carga editável, reps editável e array booleano de séries
  const [items, setItems] = useState(() =>
    (ficha?.exercicios || []).map((ex, idx) => {
      const setsCount = parseSetsCount(ex.series);
      const lastLoad = getLastLoggedLoad(sessions, ex.nome);
      return {
        key: ex.id || `${idx}`,
        nome: ex.nome,
        series: ex.series || `${setsCount}x`,
        reps: ex.reps || '10',
        cargaTexto: lastLoad || ex.carga || 'Peso Corp.',
        setsDone: Array.from({ length: setsCount }, () => false)
      };
    })
  );

  // Cronômetro geral da sessão
  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Cronômetro de descanso automático
  useEffect(() => {
    if (restRemaining <= 0) return undefined;
    const id = setInterval(() => {
      setRestRemaining((prev) => {
        if (prev <= 1) {
          playRestBeep();
          toast.success('Descanso encerrado! Próxima série!', { id: 'guided-rest-done' });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [restRemaining]);

  const stats = useMemo(() => {
    const totalSets = items.reduce((acc, it) => acc + it.setsDone.length, 0);
    const doneSets = items.reduce((acc, it) => acc + it.setsDone.filter(Boolean).length, 0);
    const pct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;
    return { totalSets, doneSets, pct };
  }, [items]);

  if (!ficha) return null;

  const toggleSet = (exIdx, setIdx) => {
    prepararAudio();
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== exIdx) return it;
        const nextSets = it.setsDone.map((done, s) => (s === setIdx ? !done : done));
        const justChecked = !it.setsDone[setIdx];
        if (justChecked) {
          setRestRemaining(restPreset);
        }
        return { ...it, setsDone: nextSets };
      })
    );
  };

  const updateItemField = (exIdx, field, val) => {
    setItems((prev) => prev.map((it, i) => (i === exIdx ? { ...it, [field]: val } : it)));
  };

  const handleFinish = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const durationMinutes = Math.max(1, Math.round(elapsedSec / 60));

      // 1. Grava cargas e séries no histórico de progressão de carga
      logWorkoutSession({
        fichaId: ficha.id,
        fichaTitle: ficha.title,
        durationMinutes,
        exercises: items.map((it) => ({
          nome: it.nome,
          cargaTexto: it.cargaTexto,
          reps: it.reps,
          seriesFeitas: it.setsDone.filter(Boolean).length,
          seriesTotal: it.setsDone.length
        }))
      });

      // 2. Opcionalmente atualiza as cargas padrão na ficha
      if (syncFichaLoads && onUpdateFichaLoads) {
        const updatedExercicios = (ficha.exercicios || []).map((ex, idx) => {
          const item = items[idx];
          if (!item) return ex;
          return { ...ex, carga: item.cargaTexto, reps: item.reps };
        });
        onUpdateFichaLoads(ficha.id, updatedExercicios);
      }

      // 3. Conclui treino no useFitnessStore (registra no banco + limpa checks)
      await onCompleteWorkout(ficha, durationMinutes);
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Erro ao finalizar treino guiado.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`Treino Guiado: ${ficha.title}`}
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col bg-slate-950 border border-cyan-500/30 rounded-3xl shadow-2xl overflow-hidden">
        {/* Topo com cronômetro */}
        <div className="px-5 py-4 border-b border-white/10 bg-gradient-to-r from-cyan-950/60 to-indigo-950/60 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-cyan-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-white truncate">{ficha.title}</h2>
            </div>
            <div className="flex items-center gap-3 mt-1 text-xs text-slate-300 font-mono">
              <span className="inline-flex items-center gap-1 text-cyan-300 font-bold">
                <Play className="w-3 h-3 fill-current" /> {formatClock(elapsedSec)}
              </span>
              <span className="text-slate-400">
                {stats.doneSets}/{stats.totalSets} séries ({stats.pct}%)
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar treino guiado"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de progresso da sessão */}
        <div className="w-full h-1.5 bg-white/5">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
            style={{ width: `${stats.pct}%` }}
          />
        </div>

        {/* Barra do Timer de Descanso */}
        <div className="px-5 py-3 border-b border-white/10 bg-black/40 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Timer className={`w-4 h-4 ${restRemaining > 0 ? 'text-amber-400 animate-pulse' : 'text-slate-400'}`} />
            <span className="text-xs font-semibold text-slate-300">
              {restRemaining > 0 ? (
                <>
                  Descanso:{' '}
                  <strong className="font-mono text-amber-300 text-sm">{formatClock(restRemaining)}</strong>
                </>
              ) : (
                'Descanso automático ao marcar série:'
              )}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {restRemaining > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => setRestRemaining((r) => r + 15)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-mono text-slate-200 inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> 15s
                </button>
                <button
                  type="button"
                  onClick={() => setRestRemaining(0)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-200 text-xs font-bold inline-flex items-center gap-1"
                >
                  <FastForward className="w-3 h-3" /> Pular
                </button>
              </>
            ) : (
              REST_PRESETS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setRestPreset(sec)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-colors ${
                    restPreset === sec
                      ? 'bg-cyan-500/25 border border-cyan-400/40 text-cyan-200'
                      : 'bg-white/5 border border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {sec}s
                </button>
              ))
            )}
          </div>
        </div>

        {/* Lista de exercícios com séries clicáveis e carga editável */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 custom-scrollbar">
          {items.map((item, exIdx) => {
            const doneCount = item.setsDone.filter(Boolean).length;
            const allDone = doneCount === item.setsDone.length && item.setsDone.length > 0;
            return (
              <div
                key={item.key}
                className={`p-4 rounded-2xl border transition-all space-y-3 ${
                  allDone
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-white/[0.04] border-white/10'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {allDone && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                    <h3 className={`text-sm font-bold truncate ${allDone ? 'text-emerald-200' : 'text-white'}`}>
                      {item.nome}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="text"
                      aria-label={`Carga de ${item.nome}`}
                      value={item.cargaTexto}
                      onChange={(e) => updateItemField(exIdx, 'cargaTexto', e.target.value)}
                      placeholder="Carga (ex: 40kg)"
                      className="w-24 bg-black/50 border border-cyan-500/30 rounded-lg px-2 py-1 text-xs font-mono font-bold text-cyan-300 text-center focus:outline-none focus:border-cyan-400"
                    />
                    <input
                      type="text"
                      aria-label={`Repetições de ${item.nome}`}
                      value={item.reps}
                      onChange={(e) => updateItemField(exIdx, 'reps', e.target.value)}
                      placeholder="Reps"
                      className="w-20 bg-black/50 border border-white/10 rounded-lg px-2 py-1 text-xs font-mono text-slate-300 text-center focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                {/* Botões de séries */}
                <div className="flex flex-wrap items-center gap-2">
                  {item.setsDone.map((done, setIdx) => (
                    <button
                      key={`${item.key}-s-${setIdx}`}
                      type="button"
                      onClick={() => toggleSet(exIdx, setIdx)}
                      aria-pressed={done}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition-all ${
                        done
                          ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200 shadow-sm'
                          : 'bg-black/40 border-white/10 text-slate-400 hover:border-cyan-500/40 hover:text-white'
                      }`}
                    >
                      {done ? '✓ ' : ''}Série {setIdx + 1}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-4 border-t border-white/10 bg-white/[0.03] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={syncFichaLoads}
              onChange={(e) => setSyncFichaLoads(e.target.checked)}
              className="w-4 h-4 rounded border-white/20 bg-black/50 text-cyan-500"
            />
            <span>Atualizar cargas editadas na ficha</span>
          </label>

          <button
            type="button"
            onClick={handleFinish}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-emerald-500/20 disabled:opacity-50 transition-all"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Salvando...' : 'Finalizar & Salvar Cargas'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
