// src/components/fitness/LoadProgressionChart.jsx
import React, { useMemo, useState } from 'react';
import { Dumbbell, Trophy, TrendingUp } from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTooltip, ResponsiveContainer
} from 'recharts';
import {
  useWorkoutLoadStore,
  getTrackedExercises,
  getExerciseLoadSeries
} from '../../store/useWorkoutLoadStore';

export default function LoadProgressionChart() {
  const sessions = useWorkoutLoadStore((s) => s.sessions);

  const trackedExercises = useMemo(() => getTrackedExercises(sessions), [sessions]);
  const [selectedExercise, setSelectedExercise] = useState('');

  const activeExercise = useMemo(() => {
    if (selectedExercise && trackedExercises.includes(selectedExercise)) return selectedExercise;
    return trackedExercises[0] || '';
  }, [selectedExercise, trackedExercises]);

  const series = useMemo(
    () => getExerciseLoadSeries(sessions, activeExercise),
    [sessions, activeExercise]
  );

  return (
    <div className="bg-gradient-to-b from-white/10 to-white/5 border border-white/10 p-5 sm:p-6 rounded-3xl backdrop-blur-xl shadow-2xl flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Dumbbell size={18} className="text-emerald-400" /> Progressão de Carga
          </h2>
          <p className="text-[11px] text-slate-400">
            Evolução em kg registrada pelo Modo Treino Guiado
          </p>
        </div>

        {trackedExercises.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            {series.maxKg > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
                <Trophy size={12} /> PR: {series.maxKg}kg
              </span>
            )}
            {series.deltaKg !== 0 && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-1 rounded-xl border ${
                  series.deltaKg > 0
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                }`}
              >
                <TrendingUp size={12} /> {series.deltaKg > 0 ? `+${series.deltaKg}` : series.deltaKg}kg
              </span>
            )}
            <select
              aria-label="Exercício para gráfico de carga"
              value={activeExercise}
              onChange={(e) => setSelectedExercise(e.target.value)}
              className="bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer max-w-[200px]"
            >
              {trackedExercises.map((ex) => (
                <option key={ex} value={ex} className="bg-slate-900">
                  {ex}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="h-44 sm:h-52 w-full">
        {series.points.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs sm:text-sm border border-dashed border-white/10 rounded-2xl text-center px-4 gap-1.5">
            <Dumbbell size={22} className="opacity-40" />
            <span>
              Inicie uma ficha usando o botão <strong className="text-cyan-300">Guiar</strong> para registrar suas cargas e acompanhar a progressão aqui.
            </span>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series.points} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorLoadKg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
              <XAxis dataKey="label" stroke="#ffffff40" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis domain={['auto', 'auto']} stroke="#ffffff40" fontSize={10} tickLine={false} axisLine={false} unit="kg" />
              <RechartsTooltip
                contentStyle={{ backgroundColor: '#0f172a', borderColor: '#ffffff1a', borderRadius: '12px', fontSize: '12px' }}
                formatter={(val, _name, props) => [
                  `${val} kg${props.payload?.reps ? ` (${props.payload.reps} reps)` : ''}`,
                  activeExercise
                ]}
              />
              <Area type="monotone" dataKey="cargaKg" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#colorLoadKg)" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
