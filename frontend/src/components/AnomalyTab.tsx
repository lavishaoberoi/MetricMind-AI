import React, { useEffect, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import { Activity, AlertTriangle, Loader2, Search } from 'lucide-react';
import { fetchAnomalies, investigateAnomaly } from '../api';
import type { AnomalyResponse, RootCauseResponse } from '../types';
import { ExecutiveCard } from './ExecutiveCard';

interface AnomalyTabProps {
  numericColumns: string[];
  isDark: boolean;
}

export const AnomalyTab: React.FC<AnomalyTabProps> = ({ numericColumns, isDark }) => {
  const defaultMetric = numericColumns.includes('revenue')
    ? 'revenue'
    : numericColumns[0] || 'revenue';
  const [metric, setMetric] = useState(defaultMetric);
  const [data, setData] = useState<AnomalyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [investigatingId, setInvestigatingId] = useState<string | null>(null);
  const [investigation, setInvestigation] = useState<RootCauseResponse | null>(null);
  const chartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (numericColumns.length && !numericColumns.includes(metric)) {
      setMetric(defaultMetric);
    }
  }, [numericColumns, defaultMetric, metric]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setInvestigation(null);
    fetchAnomalies(metric, 2.5)
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [metric]);

  useEffect(() => {
    const el = chartRef.current;
    if (!el || !data || !data.series.length) return;

    const textColor = isDark ? '#cbd5e1' : '#334155';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(100, 116, 139, 0.15)';

    const normalDates = data.series.map((p) => p.date);
    const actualVals = data.series.map((p) => p.value);
    const expectedVals = data.series.map((p) => p.expected);

    const anomalyPoints = data.series.filter((p) => p.is_anomaly);

    const traces = [
      {
        type: 'scatter',
        mode: 'lines',
        name: 'Rolling Baseline',
        x: normalDates,
        y: expectedVals,
        line: { color: '#94a3b8', width: 1.5, dash: 'dot' },
      },
      {
        type: 'scatter',
        mode: 'lines',
        name: metric.replace(/_/g, ' '),
        x: normalDates,
        y: actualVals,
        line: { color: '#6366f1', width: 2 },
      },
      {
        type: 'scatter',
        mode: 'markers',
        name: 'Flagged Anomaly (>2.5σ / IForest)',
        x: anomalyPoints.map((p) => p.date),
        y: anomalyPoints.map((p) => p.value),
        text: anomalyPoints.map((p) => `Z=${p.z_score}σ (${p.direction})`),
        marker: {
          color: anomalyPoints.map((p) => (p.direction === 'spike' ? '#f59e0b' : '#f43f5e')),
          size: 11,
          symbol: 'diamond',
          line: { width: 1.5, color: '#ffffff' },
        },
      },
    ];

    Plotly.react(
      el,
      traces,
      {
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: 'rgba(0,0,0,0)',
        font: { family: 'Inter, sans-serif', color: textColor, size: 12 },
        margin: { t: 24, r: 20, b: 48, l: 64 },
        legend: { orientation: 'h', y: 1.12 },
        xaxis: { gridcolor: gridColor, automargin: true },
        yaxis: { title: metric.replace(/_/g, ' '), gridcolor: gridColor, automargin: true },
      },
      { responsive: true, displayModeBar: false }
    );

    return () => {
      Plotly.purge(el);
    };
  }, [data, metric, isDark]);

  const handleInvestigate = async (id: string, date: string) => {
    setInvestigatingId(id);
    try {
      const res = await investigateAnomaly(metric, date);
      setInvestigation(res);
    } finally {
      setInvestigatingId(null);
    }
  };

  const quickMetrics = ['revenue', 'refunds', 'churn', 'cac'].filter((m) =>
    numericColumns.includes(m)
  );
  const selectableMetrics = quickMetrics.length ? quickMetrics : numericColumns;

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="glass-card rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Activity className="w-5 h-5 text-amber-500" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              IsolationForest + Z-Score (&gt; 2.5σ) Anomaly Detection
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically flags statistical spikes and drops across time-series metrics.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {selectableMetrics.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMetric(m)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors cursor-pointer ${
                metric === m
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {m.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Time-Series Chart */}
      <div className="glass-card rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-4">
        {loading ? (
          <div className="h-[340px] flex items-center justify-center text-xs text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Running IsolationForest & Z-score scan...
          </div>
        ) : (
          <div ref={chartRef} className="w-full h-[340px]" />
        )}
      </div>

      {/* Root Cause Investigation Result */}
      {investigation && (
        <div className="space-y-3">
          <ExecutiveCard
            insight={{
              observation: investigation.observation,
              root_cause_hypothesis: investigation.root_cause_hypothesis,
              recommended_action: investigation.recommended_action,
            }}
            title={`Root Cause Investigation — ${investigation.date} (${investigation.metric})`}
          />
        </div>
      )}

      {/* Flagged Anomalies Table */}
      {data && (
        <div className="glass-card rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Flagged Anomalies ({data.summary.anomaly_count})
            </h4>
          </div>

          {data.anomalies.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No anomalies exceeded the {data.z_threshold}σ / IsolationForest threshold for {metric}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Actual</th>
                    <th className="py-2 pr-3 font-medium">Expected</th>
                    <th className="py-2 pr-3 font-medium">Z-Score</th>
                    <th className="py-2 pr-3 font-medium">Deviation</th>
                    <th className="py-2 pr-3 font-medium">Method</th>
                    <th className="py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {data.anomalies.map((anom) => (
                    <tr key={anom.id} className="text-slate-700 dark:text-slate-300">
                      <td className="py-2.5 pr-3 font-mono font-medium">{anom.date}</td>
                      <td className="py-2.5 pr-3 font-mono">{anom.value.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 font-mono text-slate-500">
                        {anom.expected_value.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold">
                        <span
                          className={
                            anom.direction === 'spike'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {anom.z_score > 0 ? '+' : ''}
                          {anom.z_score}σ
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {anom.deviation_pct > 0 ? '+' : ''}
                        {anom.deviation_pct}%
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px]">
                          {anom.detection_method}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleInvestigate(anom.id, anom.date)}
                          disabled={investigatingId === anom.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer"
                        >
                          {investigatingId === anom.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Search className="w-3.5 h-3.5" />
                          )}
                          Investigate Root Cause
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
