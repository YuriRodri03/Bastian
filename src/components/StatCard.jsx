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
      className={`bg-white/5 border border-white/10 p-5 sm:p-6 rounded-3xl backdrop-blur-xl shadow-xl flex flex-col justify-between relative overflow-hidden group transition-all ${
        interactive
          ? 'cursor-pointer hover:bg-white/[0.08] hover:border-white/25 hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-cyan-500/40'
          : ''
      }`}
    >
      <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity pointer-events-none">
        <Icon size={64} className={colorClass} />
      </div>
      <div>
        <div className={`flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider mb-2 ${colorClass}`}>
          <span className="flex items-center gap-2 min-w-0 truncate">
            <Icon size={16} className="shrink-0" />
            <span className="truncate">{title}</span>
          </span>
          {interactive && (
            <ArrowUpRight
              size={14}
              className="shrink-0 opacity-0 group-hover:opacity-90 transition-opacity text-slate-300"
            />
          )}
        </div>
        <div className="text-xl sm:text-2xl font-bold font-mono text-slate-100">
          {mainValue}
        </div>
        {subtext && <p className="text-xs text-slate-400 mt-1">{subtext}</p>}
      </div>
      <div className="mt-5 sm:mt-6 pt-3.5 sm:pt-4 border-t border-white/10 flex justify-between items-center text-xs text-slate-400">
        {footerContent}
      </div>
    </div>
  );
}