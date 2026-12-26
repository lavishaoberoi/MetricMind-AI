import React from 'react';
import { Database, GitCompareArrows } from 'lucide-react';
import type { EdaResponse } from '../types';

interface SchemaProfilingViewProps {
  eda: EdaResponse | null;
}

export const SchemaProfilingView: React.FC<SchemaProfilingViewProps> = ({ eda }) => {
  if (!eda) return null;

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#E0F2FE] dark:bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              Data Schema & Automated EDA Profiling
            </h2>
            <p className="text-xs text-[#71717A] tabular-nums">
              Active table <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">business_data</span> ({eda.dataset_name}) ·{' '}
              {eda.row_count.toLocaleString()} rows · {eda.column_count} columns ·{' '}
              {eda.missing_values} missing ({eda.missing_pct}%)
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Column Profiles */}
        <div className="lg:col-span-2 rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-5 overflow-x-auto">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A] mb-3">
            Column Profiles
          </h3>
          <table className="w-full text-xs text-left border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[#E4E4E7] dark:border-white/[0.08] text-[#71717A]">
                <th className="py-2 pr-3 font-medium">Column</th>
                <th className="py-2 pr-3 font-medium">Kind</th>
                <th className="py-2 pr-3 font-medium">Unique</th>
                <th className="py-2 pr-3 font-medium">Missing</th>
                <th className="py-2 font-medium">Range / Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] dark:divide-white/[0.06]">
              {eda.profiles.map((col) => (
                <tr key={col.name} className="text-[#09090B] dark:text-[#FAFAFA]">
                  <td className="py-2.5 pr-3 font-mono font-medium">{col.name}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold ${
                        col.kind === 'numeric'
                          ? 'bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                          : col.kind === 'datetime'
                          ? 'bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15]'
                          : 'bg-[#F8F9FA] text-[#71717A] dark:bg-white/[0.06] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {col.kind}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono">{col.unique}</td>
                  <td className="py-2.5 pr-3 font-mono">{col.missing}</td>
                  <td className="py-2.5 text-[11px] text-[#71717A]">
                    {col.kind === 'numeric' ? (
                      <span className="font-mono">
                        {typeof col.min === 'number'
                          ? col.min.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })
                          : '—'}{' '}
                        –{' '}
                        {typeof col.max === 'number'
                          ? col.max.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })
                          : '—'}{' '}
                        •{' '}
                        <span className="text-[#09090B] dark:text-[#FAFAFA] font-medium">
                          Avg:{' '}
                          {typeof col.mean === 'number'
                            ? col.mean.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : '—'}
                        </span>
                      </span>
                    ) : col.kind === 'datetime' ? (
                      <span className="font-mono">
                        {col.min} → {col.max}
                      </span>
                    ) : col.top_values && col.top_values.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1">
                        {(col.unique > 5 ? col.top_values.slice(0, 4) : col.top_values).map(
                          (val) => (
                            <span
                              key={val}
                              className="px-1.5 py-0.5 rounded bg-[#F8F9FA] dark:bg-white/[0.06] border border-[#E4E4E7] dark:border-white/[0.08] text-[10px] text-[#09090B] dark:text-[#FAFAFA]"
                            >
                              {val}
                            </span>
                          )
                        )}
                        {col.unique > 5 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E0F2FE] dark:bg-[#38BDF8]/15 text-[10px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                            +{col.unique - 4} more
                          </span>
                        )}
                      </div>
                    ) : (
                      <span>{col.unique} categories</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Top Correlations */}
        <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A] mb-3 flex items-center gap-1.5">
            <GitCompareArrows className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
            Top Correlations (Pearson r)
          </h3>
          <div className="space-y-2.5">
            {eda.top_correlations.length === 0 ? (
              <p className="text-xs text-[#71717A]">Not enough numeric columns.</p>
            ) : (
              eda.top_correlations.map((c, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.08] text-xs tabular-nums"
                >
                  <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">
                    {c.col_a} ↔ {c.col_b}
                  </span>
                  <span
                    className={`font-mono font-semibold px-2 py-0.5 rounded ${
                      c.correlation >= 0
                        ? 'bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                        : 'bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6]'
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
    </div>
  );
};
