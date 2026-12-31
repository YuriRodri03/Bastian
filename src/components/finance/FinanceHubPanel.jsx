// src/components/finance/FinanceHubPanel.jsx
// Hub unificado com abas e opção de recolher para evitar 3 painéis empilhados acima do extrato.
import React, { useState } from 'react';
import { BarChart3, Target, PiggyBank, ChevronDown, ChevronUp } from 'lucide-react';
import FinanceAnalyticsPanel from '../FinanceAnalyticsPanel';
import BudgetPanel from './BudgetPanel';
import GoalsPanel from './GoalsPanel';
import { useBudgetStore } from '../../store/useBudgetStore';
import { useGoalStore } from '../../store/useGoalStore';

export default function FinanceHubPanel({
  transactions,
  filterMonth,
  filterYear,
  isProjected,
  hideValues,
  activeCategoryFilter,
  monthlyContribution,
  onSelectMonth,
  onSelectCategory,
  onAddTransaction
}) {
  const [activeTab, setActiveTab] = useState('analytics'); // 'analytics' | 'budgets' | 'goals'
  const [collapsed, setCollapsed] = useState(false);

  const budgetsCount = useBudgetStore((s) => Object.keys(s.budgets || {}).length);
  const goalsCount = useGoalStore((s) => (s.goals || []).length);

  const tabs = [
    { id: 'analytics', label: 'Análises', icon: BarChart3, count: null, activeCls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40' },
    { id: 'budgets', label: 'Orçamentos', icon: Target, count: budgetsCount, activeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40' },
    { id: 'goals', label: 'Metas (Caixinhas)', icon: PiggyBank, count: goalsCount, activeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40' }
  ];

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    if (collapsed) setCollapsed(false);
  };

  return (
    <section className="w-full max-w-7xl mb-6 surface-secondary rounded-2xl sm:rounded-3xl backdrop-blur-xl overflow-hidden">
      {/* Barra de Abas + Recolher */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 sm:py-3 border-b border-white/10 bg-black/25">
        <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = !collapsed && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                aria-pressed={isActive}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? tab.activeCls
                    : 'bg-white/[0.03] border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.07]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-black/40 text-slate-300">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expandir painel financeiro' : 'Recolher painel para ver o extrato logo'}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
        >
          <span className="hidden sm:inline">{collapsed ? 'Expandir' : 'Recolher'}</span>
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
      </div>

      {/* Conteúdo da Aba Ativa */}
      {!collapsed && (
        <div>
          {activeTab === 'analytics' && (
            <FinanceAnalyticsPanel
              embedded
              transactions={transactions}
              filterMonth={filterMonth}
              filterYear={filterYear}
              isProjected={isProjected}
              hideValues={hideValues}
              activeCategoryFilter={activeCategoryFilter}
              onSelectMonth={onSelectMonth}
              onSelectCategory={onSelectCategory}
            />
          )}

          {activeTab === 'budgets' && (
            <BudgetPanel
              embedded
              transactions={transactions}
              filterMonth={filterMonth}
              filterYear={filterYear}
              hideValues={hideValues}
              onAddTransaction={onAddTransaction}
              onSelectCategory={onSelectCategory}
            />
          )}

          {activeTab === 'goals' && (
            <GoalsPanel
              embedded
              hideValues={hideValues}
              monthlyContribution={monthlyContribution}
            />
          )}
        </div>
      )}
    </section>
  );
}
