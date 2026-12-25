import React from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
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
  if (Math.abs(kpi.value) >= 1_000_000) {
    return `${(kpi.value / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(kpi.value) >= 10_000) {
    return `${(kpi.value / 1_000).toFixed(1)}K`;
  }
  return kpi.value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function Sparkline({ data, isAlert }: { data: number[]; isAlert: boolean }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 88;
  const h = 28;

  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - ((v - min) / range) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const stroke = isAlert ? '#F472B6' : '#38BDF8';

  return (
    <svg width={w} height={h} className="overflow-visible shrink-0">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export const KpiHeader: React.FC<KpiHeaderProps> = ({ eda, loading }) => {
  if (loading && !eda) {
    return (
      <div className="h-24 rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] animate-pulse mb-6" />
    );
  }

  if (!eda) return null;

  return (
    <section className="mb-6">
      {/* Unified Minimalist KPI Strip */}
      <div
        className={`rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] grid grid-cols-1 sm:grid-cols-2 ${
          eda.kpis.length >= 4
            ? 'xl:grid-cols-4'
            : eda.kpis.length === 3
            ? 'xl:grid-cols-3'
            : eda.kpis.length === 2
            ? 'xl:grid-cols-2'
            : 'xl:grid-cols-1'
        } divide-y sm:divide-y-0 sm:divide-x divide-[#E4E4E7] dark:divide-white/[0.08]`}
      >
        {eda.kpis.map((kpi, idx) => {
          const isInverseMetric =
            kpi.id.includes('refund') || kpi.id.includes('churn') || kpi.id.includes('cac');
          const isPositiveTrend = kpi.growth_pct >= 0;
          const isAlert = isInverseMetric ? isPositiveTrend : !isPositiveTrend;

          return (
            <div
              key={kpi.id}
              className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8F9FA]/70 dark:hover:bg-white/[0.02] transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#71717A] truncate">
                    {kpi.label}
                  </span>
                  {idx === 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FACC15]" title="Primary KPI" />
                  )}
                </div>
                <p className="mt-1 text-xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                  {formatKpiValue(kpi)}
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums ${
                      isAlert
                        ? 'bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6]'
                        : 'bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                    }`}
                  >
                    {isPositiveTrend ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {kpi.growth_pct >= 0 ? '+' : ''}
                    {kpi.growth_pct}%
                  </span>
                  <span className="text-[10px] text-[#71717A]">PoP</span>
                </div>
              </div>

              <Sparkline data={kpi.sparkline} isAlert={isAlert} />
            </div>
          );
        })}
      </div>
    </section>
  );
};
