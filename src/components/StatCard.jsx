import React from 'react';
import { ArrowUpRight } from 'lucide-react';

export default function StatCard({ title, icon: Icon, colorClass, mainValue, subtext, footerContent, onClick }) {
  const interactive = typeof onClick === 'function';
  return (
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`surface-primary p-3.5 sm:p-5 lg:p-6 rounded-2xl sm:rounded-3xl backdrop-blur-xl flex flex-col justify-between relative overflow-hidden group transition-all ${
        interactive
          ? 'cursor-pointer hover:bg-white/[0.08] hover:border-white/25 hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-cyan-500/40'
          : ''
      }`}
    >
      <div className="absolute -top-1 -right-1 p-4 sm:p-6 opacity-[0.07] group-hover:opacity-15 transition-opacity pointer-events-none">
        <Icon className={`w-12 h-12 sm:w-16 sm:h-16 ${colorClass}`} />
      </div>
      <div className="relative z-10 min-w-0">
        <div className={`flex items-center justify-between gap-1.5 text-[10px] sm:text-xs font-semibold uppercase tracking-wider mb-1.5 sm:mb-2 ${colorClass}`}>
          <span className="flex items-center gap-1.5 sm:gap-2 min-w-0 truncate">
            <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">{title}</span>
          </span>
          {interactive && (
            <ArrowUpRight
              size={14}
              className="shrink-0 opacity-0 group-hover:opacity-90 transition-opacity text-slate-300 hidden sm:block"
            />
          )}
        </div>
        <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-100 tracking-tight truncate">
          {mainValue}
        </div>
        {subtext && <div className="text-[11px] sm:text-xs text-slate-400 mt-1 min-w-0">{subtext}</div>}
      </div>
      <div className="relative z-10 mt-3.5 sm:mt-5 pt-2.5 sm:pt-3.5 border-t border-white/10 flex flex-wrap justify-between items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs text-slate-400">
        {footerContent}
      </div>
    </div>
  );
}