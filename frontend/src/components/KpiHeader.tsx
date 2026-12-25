import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Database,
  GitCompareArrows,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { EdaResponse, KpiCard } from '../types';

interface KpiHeaderProps {
  eda: EdaResponse | null;
  loading: boolean;
}

function formatKpiValue(kpi: KpiCard): string {
  if (kpi.format === 'currency') {
    if (Math.abs(kpi.value) >= 1_000_000) {
      return `$${(kpi.value / 1_000_000).toFixed(2)}M`;
    }
    if (Math.abs(kpi.value) >= 1_000) {
      return `$${(kpi.value / 1_000).toFixed(1)}K`;
    }
    return `$${kpi.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }
  if (kpi.format === 'percent') {
    return `${kpi.value.toFixed(2)}%`;
  }
  return kpi.value.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 110;
  const h = 34;

  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - ((v - min) / range) * (h - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const stroke = positive ? '#10b981' : '#f43f5e';

  return (
    <svg width={w} height={h} className="overflow-visible shrink-0">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export const KpiHeader: React.FC<KpiHeaderProps> = ({ eda, loading }) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (loading && !eda) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (!eda) return null;

  return (
    <section className="mb-6 space-y-3">
      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {eda.kpis.map((kpi) => {
          const isInverseGood =
            kpi.id.includes('refund') || kpi.id.includes('churn') || kpi.id.includes('cac');
          const isPositiveTrend = kpi.growth_pct >= 0;
          const isHealthy = isInverseGood ? !isPositiveTrend : isPositiveTrend;

          return (
            <div
              key={kpi.id}
              className="glass-card rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-white/80 dark:bg-slate-900/70 p-4 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {kpi.label}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {formatKpiValue(kpi)}
                  </p>
                </div>
                <Sparkline data={kpi.sparkline} positive={isHealthy} />
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span
                  className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full ${
                    isHealthy
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {isPositiveTrend ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {kpi.growth_pct >= 0 ? '+' : ''}
                  {kpi.growth_pct}% PoP
                </span>
                <span className="text-slate-400 dark:text-slate-500">
                  {kpi.aggregation === 'mean' ? 'Period Avg' : 'Cumulative'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Collapsible Data Schema & Profiling Drawer */}
      <div className="glass-card rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-white/75 dark:bg-slate-900/60 overflow-hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
        >
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <Database className="w-4 h-4 text-indigo-500" />
              Data Schema & Automated EDA Profiling
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
              {eda.dataset_name}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              <strong className="text-slate-700 dark:text-slate-200">
                {eda.row_count.toLocaleString()}
              </strong>{' '}
              rows ·{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {eda.column_count}
              </strong>{' '}
              cols ·{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {eda.missing_values}
              </strong>{' '}
              missing ({eda.missing_pct}%)
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
            {drawerOpen ? 'Hide Profiling' : 'Inspect Schema & Correlations'}
            {drawerOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {drawerOpen && (
          <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Column Profiling Table */}
            <div className="lg:col-span-2 overflow-x-auto">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Column Profiles
              </h4>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-1.5 pr-3 font-medium">Column</th>
                    <th className="py-1.5 pr-3 font-medium">Kind</th>
                    <th className="py-1.5 pr-3 font-medium">Unique</th>
                    <th className="py-1.5 pr-3 font-medium">Missing</th>
                    <th className="py-1.5 font-medium">Range / Mean</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {eda.profiles.map((col) => (
                    <tr key={col.name} className="text-slate-700 dark:text-slate-300">
                      <td className="py-1.5 pr-3 font-mono font-medium text-slate-900 dark:text-white">
                        {col.name}
                      </td>
                      <td className="py-1.5 pr-3">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">
                          {col.kind}
                        </span>
                      </td>
                      <td className="py-1.5 pr-3">{col.unique}</td>
                      <td className="py-1.5 pr-3">{col.missing}</td>
                      <td className="py-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {col.kind === 'numeric'
                          ? `${col.min} .. ${col.max} (μ=${col.mean})`
                          : col.kind === 'datetime'
                          ? `${col.min} → ${col.max}`
                          : `${col.unique} categories`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Top Correlations */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <GitCompareArrows className="w-3.5 h-3.5 text-indigo-500" />
                Top Correlations (Pearson r)
              </h4>
              <div className="space-y-2">
                {eda.top_correlations.length === 0 ? (
                  <p className="text-xs text-slate-500">Not enough numeric columns.</p>
                ) : (
                  eda.top_correlations.map((c, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 text-xs"
                    >
                      <span className="font-mono text-slate-700 dark:text-slate-200">
                        {c.col_a} ↔ {c.col_b}
                      </span>
                      <span
                        className={`font-semibold ${
                          c.correlation >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {c.correlation > 0 ? '+' : ''}
                        {c.correlation}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
