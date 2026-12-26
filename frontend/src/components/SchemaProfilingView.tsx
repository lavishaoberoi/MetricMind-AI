import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  GitCompareArrows,
  Search,
  Table2,
  X,
} from 'lucide-react';
import type { EdaResponse } from '../types';

interface SchemaProfilingViewProps {
  eda: EdaResponse | null;
  onInvestigateCorrelation?: (colA: string, colB: string) => void;
}

export const SchemaProfilingView: React.FC<SchemaProfilingViewProps> = ({
  eda,
  onInvestigateCorrelation,
}) => {
  const [colFilter, setColFilter] = useState('');

  const allColumns = useMemo(
    () => (eda ? eda.profiles.map((p) => p.name) : []),
    [eda]
  );

  const visibleColumns = useMemo(() => {
    const q = colFilter.trim().toLowerCase();
    if (!q) return allColumns;
    return allColumns.filter((c) => c.toLowerCase().includes(q));
  }, [allColumns, colFilter]);

  if (!eda) return null;

  const health = eda.data_health;
  const sampleRows = eda.sample_rows || [];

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
              Data Explorer & Automated EDA Profiling
            </h2>
            <p className="text-xs text-[#71717A] tabular-nums">
              Active table{' '}
              <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">business_data</span> (
              {eda.dataset_name}) · {eda.row_count.toLocaleString()} rows · {eda.column_count}{' '}
              columns · {eda.missing_values} missing ({eda.missing_pct}%)
            </p>
          </div>
        </div>
      </div>

      {/* Data Health & Statistical Reliability Callouts */}
      {health && (
        <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-4 space-y-2.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
            Data Health & Quality Checks
          </h3>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Missing Values Check */}
            {health.columns_with_missing.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                No missing values detected
              </span>
            ) : (
              health.columns_with_missing.map((cm) => (
                <span
                  key={cm.name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6] font-medium tabular-nums"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span className="font-mono">{cm.name}</span>: {cm.missing} missing ({cm.missing_pct}%)
                </span>
              ))
            )}

            {/* Auto-Cleaned Sparse/Footer Rows Notice */}
            {(health.cleaned_rows_dropped || 0) > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15] font-medium tabular-nums">
                Auto-cleaned {health.cleaned_rows_dropped} blank/sparse footer{' '}
                {health.cleaned_rows_dropped === 1 ? 'row' : 'rows'} on import
              </span>
            )}

            {/* Duplicate Rows Check */}
            {health.duplicate_rows > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6] font-medium tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5" />
                {health.duplicate_rows} duplicate {health.duplicate_rows === 1 ? 'row' : 'rows'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                0 duplicate rows
              </span>
            )}
          </div>

          {/* Small-Sample Reliability Warning */}
          {health.small_sample_warning && (
            <div className="rounded-lg border border-[#FACC15]/60 dark:border-[#FACC15]/30 bg-[#FEF9C3]/80 dark:bg-[#FACC15]/10 px-3 py-2 text-xs text-[#854D0E] dark:text-[#FACC15] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Small sample size (n = {eda.row_count} &lt; 30): Pearson correlations (r = ±1.0)
                may reflect small-sample noise rather than statistically significant trends.
              </span>
            </div>
          )}
        </div>
      )}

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
                      <div className="flex items-center justify-between gap-3">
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
                        {col.histogram_bins && col.histogram_bins.length > 0 && (
                          <div
                            className="inline-flex items-end gap-[2px] h-5 shrink-0 px-1.5 py-0.5 rounded bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.08]"
                            title={`8-bin distribution: ${col.histogram_bins.join('%, ')}%`}
                          >
                            {col.histogram_bins.map((pct, bIdx) => (
                              <span
                                key={bIdx}
                                className="w-[3px] rounded-t-[1px] bg-[#38BDF8]"
                                style={{ height: `${Math.max(12, pct)}%` }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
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

        {/* Clickable Top Correlations */}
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
                <button
                  key={idx}
                  type="button"
                  onClick={() => onInvestigateCorrelation?.(c.col_a, c.col_b)}
                  className="group w-full text-left px-3 py-2.5 rounded-lg bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.08] hover:border-[#09090B] dark:hover:border-[#38BDF8] transition-colors cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="font-mono text-[#09090B] dark:text-[#FAFAFA] truncate">
                      {c.col_a} ↔ {c.col_b}
                    </span>
                    <span
                      className={`font-mono font-semibold px-2 py-0.5 rounded shrink-0 ${
                        c.correlation >= 0
                          ? 'bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                          : 'bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6]'
                      }`}
                    >
                      {c.correlation > 0 ? '+' : ''}
                      {c.correlation}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#71717A]">
                    <span>{c.strength}</span>
                    <span className="opacity-0 group-hover:opacity-100 text-[#0284C7] dark:text-[#38BDF8] font-semibold transition-opacity">
                      Plot Scatter →
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Interactive Sample Data Table (First 25 Rows) */}
      <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Table2 className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              Data Preview (First {sampleRows.length} Rows)
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15]">
              Local Only · Never Sent to LLM
            </span>
          </div>

          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              value={colFilter}
              onChange={(e) => setColFilter(e.target.value)}
              placeholder="Filter columns..."
              className="w-44 sm:w-52 pl-8 pr-7 py-1.5 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.08] text-[#09090B] dark:text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none focus:border-[#09090B] dark:focus:border-[#38BDF8]"
            />
            {colFilter && (
              <button
                type="button"
                onClick={() => setColFilter('')}
                className="absolute right-2 text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#E4E4E7] dark:border-white/[0.08]">
          <table className="w-full text-xs text-left border-collapse tabular-nums">
            <thead className="bg-[#F8F9FA] dark:bg-[#09090B] text-[#71717A] border-b border-[#E4E4E7] dark:border-white/[0.08]">
              <tr>
                <th className="px-3 py-2 font-mono text-[10px] w-10">#</th>
                {visibleColumns.map((col) => (
                  <th key={col} className="px-3 py-2 font-semibold font-mono text-[11px] whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] dark:divide-white/[0.06]">
              {sampleRows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="text-[#09090B] dark:text-[#FAFAFA] hover:bg-[#F8F9FA] dark:hover:bg-white/[0.02]"
                >
                  <td className="px-3 py-1.5 font-mono text-[10px] text-[#71717A]">{rIdx + 1}</td>
                  {visibleColumns.map((col) => {
                    const val = row[col];
                    const isNull = val === null || val === undefined || val === '';
                    return (
                      <td key={col} className="px-3 py-1.5 font-mono text-[11px] whitespace-nowrap">
                        {isNull ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6] text-[10px] font-semibold">
                            NULL
                          </span>
                        ) : typeof val === 'number' ? (
                          val.toLocaleString('en-US', { maximumFractionDigits: 2 })
                        ) : (
                          String(val)
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
