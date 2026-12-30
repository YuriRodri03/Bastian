// src/components/agenda/AgendaPrimitives.jsx
import React from 'react';
import { Trash2 } from 'lucide-react';

export const TabButton = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`snap-center flex items-center justify-center gap-2 px-4 py-2 sm:py-1.5 rounded-lg sm:rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap flex-1 sm:flex-none ${
      active
        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm'
        : 'text-slate-400 hover:text-slate-200'
    }`}
  >
    {icon} <span>{label}</span>
  </button>
);

export const DeleteButton = ({
  confirming,
  onClick,
  title,
  confirmLabel = 'Confirmar?',
  iconSize = 16,
  className = '',
  confirmClassName = 'bg-rose-500 text-white px-3 animate-pulse',
  idleClassName = 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/10'
}) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-label={title}
    className={`transition-all flex items-center gap-1 font-bold ${className} ${
      confirming ? confirmClassName : idleClassName
    }`}
  >
    <Trash2 size={iconSize} />
    {confirming && <span>{confirmLabel}</span>}
  </button>
);
