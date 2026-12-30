// src/components/finance/FinancePrimitives.jsx
import React from 'react';
import { toBRL } from './financeShared';

export const Money = ({ value, prefix = '', hide }) => (
  <span className={hide ? 'select-none tracking-wider' : ''}>
    {hide ? 'R$ •••••' : `${prefix}${toBRL(value)}`}
  </span>
);

export const CustomTooltip = ({ active, payload, hideValues }) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0];
  return (
    <div className="bg-slate-900/95 border border-white/10 p-4 rounded-2xl backdrop-blur-xl shadow-2xl">
      <div className="flex items-center gap-2 mb-1">
        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.payload?.fill ?? item.color }}></div>
        <p className="text-xs font-semibold text-slate-300 uppercase tracking-wider">{item.name}</p>
      </div>
      <p className="text-lg font-mono font-medium text-white">
        {hideValues ? 'R$ •••••' : toBRL(item.value)}
      </p>
    </div>
  );
};

export const SummaryCard = ({
  className = '',
  title,
  titleClass = '',
  icon,
  iconBg,
  value,
  valueClass = '',
  footer,
  footerClass = 'text-slate-500'
}) => (
  <div
    className={`bg-gradient-to-br border rounded-2xl sm:rounded-3xl p-3 sm:p-6 backdrop-blur-xl shadow-lg relative overflow-hidden group transition-all duration-300 ${className}`}
  >
    <div className="flex justify-between items-center mb-2 sm:mb-4 relative z-10">
      <span className={`text-[10px] sm:text-sm tracking-wide uppercase truncate mr-2 ${titleClass}`}>{title}</span>
      <div className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl shrink-0 ${iconBg}`}>{icon}</div>
    </div>
    <div className={`font-mono text-base sm:text-2xl font-bold relative z-10 truncate ${valueClass}`}>{value}</div>
    <div className={`text-[10px] sm:text-xs mt-1.5 sm:mt-2 truncate relative z-10 ${footerClass}`}>{footer}</div>
  </div>
);
