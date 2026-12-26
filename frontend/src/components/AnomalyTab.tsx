import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import { Activity, AlertTriangle, Loader2, Search } from 'lucide-react';
import { fetchAnomalies, investigateAnomaly } from '../api';
import type { AnomalyResponse, RootCauseResponse } from '../types';
import { ExecutiveCard } from './ExecutiveCard';

interface AnomalyTabProps {
  numericColumns: string[];
  datasetName?: string;
  isDark: boolean;
}

export const AnomalyTab: React.FC<AnomalyTabProps> = React.memo(
  ({ numericColumns, datasetName = 'default', isDark }) => {
    const defaultMetric = numericColumns.includes('revenue')
      ? 'revenue'
      : numericColumns[0] || 'revenue';
    const [metric, setMetric] = useState(defaultMetric);
    const [anomalyCache, setAnomalyCache] = useState<Record<string, AnomalyResponse>>({});
    const [loading, setLoading] = useState(false);
    const [investigatingId, setInvestigatingId] = useState<string | null>(null);
    const [investigation, setInvestigation] = useState<RootCauseResponse | null>(null);
    const chartRef = useRef<HTMLDivElement | null>(null);

    const selectableMetrics = useMemo(() => {
      const quick = ['revenue', 'refunds', 'churn', 'cac'].filter((m) =>
        numericColumns.includes(m)
      );
      return quick.length ? quick : numericColumns;
    }, [numericColumns]);

    useEffect(() => {
      if (numericColumns.length && !numericColumns.includes(metric)) {
        setMetric(defaultMetric);
      }
    }, [numericColumns, defaultMetric, metric]);

    // Prefetch all selectable metrics for current dataset so switching is instant (0ms spinner)
    useEffect(() => {
      let active = true;
      setInvestigation(null);

      const loadAll = async () => {
        const activeKey = `${datasetName}:${metric}`;
        if (!anomalyCache[activeKey]) {
          setLoading(true);
        }

        try {
          const activeRes = anomalyCache[activeKey]
            ? anomalyCache[activeKey]
            : await fetchAnomalies(metric, 2.5);
          if (active) {
            setAnomalyCache((prev) => ({ ...prev, [activeKey]: activeRes }));
            setLoading(false);
          }

          // Background warm remaining metrics
          const others = selectableMetrics.filter((m) => m !== metric);
          await Promise.all(
            others.map(async (m) => {
              const key = `${datasetName}:${m}`;
              if (!anomalyCache[key]) {
                const res = await fetchAnomalies(m, 2.5);
                if (active) {
                  setAnomalyCache((prev) => ({ ...prev, [key]: res }));
                }
              }
            })
          );
        } finally {
          if (active) setLoading(false);
        }
      };

      loadAll();
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [datasetName, selectableMetrics.join(',')]);

    const handleSelectMetric = async (nextMetric: string) => {
      setMetric(nextMetric);
      setInvestigation(null);
      const key = `${datasetName}:${nextMetric}`;
      if (!anomalyCache[key]) {
        setLoading(true);
        try {
          const res = await fetchAnomalies(nextMetric, 2.5);
          setAnomalyCache((prev) => ({ ...prev, [key]: res }));
        } finally {
          setLoading(false);
        }
      }
    };

    const data = anomalyCache[`${datasetName}:${metric}`] || null;

    // Smooth in-place Plotly.react() update without unmounting/purging on metric switch
    useEffect(() => {
      const el = chartRef.current;
      if (!el || !data || !data.series.length) return;

      const textColor = isDark ? '#A1A1AA' : '#71717A';
      const gridColor = isDark ? 'rgba(255, 255, 255, 0.07)' : '#E4E4E7';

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
          line: { color: textColor, width: 1.2, dash: 'dot' },
        },
        {
          type: 'scatter',
          mode: 'lines',
          name: metric.replace(/_/g, ' '),
          x: normalDates,
          y: actualVals,
          line: { color: '#38BDF8', width: 1.75, shape: 'spline' },
        },
        {
          type: 'scatter',
          mode: 'markers',
          name: 'Unusual Shift',
          x: anomalyPoints.map((p) => p.date),
          y: anomalyPoints.map((p) => p.value),
          text: anomalyPoints.map(
            (p) => `${p.direction === 'spike' ? 'Spike' : 'Drop'} (${p.z_score}σ)`
          ),
          marker: {
            color: anomalyPoints.map((p) => (p.direction === 'spike' ? '#FACC15' : '#F472B6')),
            size: 10,
            symbol: 'diamond',
            line: { width: 1.5, color: isDark ? '#09090B' : '#FFFFFF' },
          },
        },
      ];

      Plotly.react(
        el,
        traces,
        {
          paper_bgcolor: 'rgba(0,0,0,0)',
          plot_bgcolor: 'rgba(0,0,0,0)',
          font: { family: 'Inter, sans-serif', color: textColor, size: 11 },
          margin: { t: 20, r: 16, b: 46, l: 58 },
          legend: { orientation: 'h', y: 1.12 },
          xaxis: { gridcolor: gridColor, griddash: 'dot', automargin: true },
          yaxis: {
            title: { text: metric.replace(/_/g, ' '), font: { size: 11, color: textColor } },
            gridcolor: gridColor,
            griddash: 'dot',
            automargin: true,
          },
          hoverlabel: {
            bgcolor: isDark ? '#121215' : '#09090B',
            bordercolor: '#F472B6',
            font: { family: 'Inter, sans-serif', color: '#FAFAFA', size: 12 },
          },
        },
        { responsive: true, displayModeBar: false }
      );
    }, [data, metric, isDark]);

    // Purge Plotly only on unmount
    useEffect(() => {
      const el = chartRef.current;
      return () => {
        if (el) Plotly.purge(el);
      };
    }, []);

    const handleInvestigate = async (id: string, date: string) => {
      setInvestigatingId(id);
      try {
        const res = await investigateAnomaly(metric, date);
        setInvestigation(res);
      } finally {
        setInvestigatingId(null);
      }
    };

    const summarySentence = useMemo(() => {
      if (!data) return null;
      if (data.no_date_column && data.message) {
        return data.message;
      }
      const metricLabel = metric.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      const count = data.summary.anomaly_count;
      if (count === 0 || data.anomalies.length === 0) {
        return `No unusual shifts detected in ${metricLabel} across the analyzed period.`;
      }
      const biggest = [...data.anomalies].sort(
        (a, b) => Math.abs(b.deviation_pct) - Math.abs(a.deviation_pct)
      )[0];
      const parsedDate = new Date(`${biggest.date}T00:00:00`);
      const formattedDate = Number.isNaN(parsedDate.getTime())
        ? biggest.date
        : parsedDate.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });
      const kindWord = biggest.direction === 'spike' ? 'spike' : 'drop';
      const sign = biggest.deviation_pct > 0 ? '+' : '';
      return `Detected ${count} unusual shift${count === 1 ? '' : 's'} in ${metricLabel} — largest ${kindWord} was ${sign}${Math.round(biggest.deviation_pct)}% on ${formattedDate}.`;
    }, [data, metric]);

    return (
      <div className="space-y-5">
        {/* Header & Metric Selector */}
        <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#FCE7F3] dark:bg-[#F472B6]/15 text-[#9D174D] dark:text-[#F472B6] flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                Unusual Activity Monitor
              </h3>
              <p className="text-xs text-[#71717A]">
                Automatically highlights unexpected spikes, drops, and pattern shifts across your metrics.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectableMetrics.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleSelectMetric(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  metric === m
                    ? 'bg-[#09090B] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#09090B]'
                    : 'bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.08] text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                }`}
              >
                {m.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Plain-English Summary Banner */}
        {summarySentence && (
          <div className="rounded-xl border border-[#FACC15]/60 dark:border-[#FACC15]/30 bg-[#FEF9C3]/75 dark:bg-[#FACC15]/[0.08] px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-[#854D0E] dark:text-[#FACC15]">
            <span className="w-2 h-2 rounded-full bg-[#FACC15] shrink-0" />
            <span>{summarySentence}</span>
          </div>
        )}

        {/* Time-Series Chart */}
        {!data?.no_date_column && (
          <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-4 relative">
            {loading && !data && (
              <div className="h-[320px] flex items-center justify-center text-xs text-[#71717A] gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading pre-computed anomaly scan...
              </div>
            )}
            <div
              ref={chartRef}
              className={`w-full h-[320px] ${loading && !data ? 'hidden' : ''}`}
            />
          </div>
        )}

        {/* Root Cause Investigation Result */}
        {investigation && (
          <ExecutiveCard
            insight={{
              observation: investigation.observation,
              root_cause_hypothesis: investigation.root_cause_hypothesis,
              recommended_action: investigation.recommended_action,
            }}
            title={`Root Cause Investigation — ${investigation.date} (${investigation.metric})`}
          />
        )}

        {/* Flagged Anomalies Table */}
        {data && (
          <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#9D174D] dark:text-[#F472B6]" />
                Flagged Anomalies ({data.summary.anomaly_count})
              </h4>
            </div>

            {data.anomalies.length === 0 ? (
              <p className="text-xs text-[#71717A] py-4 text-center">
                No anomalies exceeded the {data.z_threshold}σ / IsolationForest threshold for {metric}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] dark:border-white/[0.08] text-[#71717A]">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">Actual</th>
                      <th className="py-2 pr-3 font-medium">Expected</th>
                      <th className="py-2 pr-3 font-medium">Severity</th>
                      <th className="py-2 pr-3 font-medium">Deviation</th>
                      <th className="py-2 pr-3 font-medium">Trigger</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7] dark:divide-white/[0.06]">
                    {data.anomalies.map((anom) => {
                      const isCritical =
                        anom.severity === 'critical' || Math.abs(anom.z_score) >= 3.5;
                      const triggerLabel =
                        anom.detection_method === 'IsolationForest'
                          ? 'Pattern Shift'
                          : anom.direction === 'spike'
                          ? 'Spike'
                          : 'Drop';
                      return (
                        <tr key={anom.id} className="text-[#09090B] dark:text-[#FAFAFA]">
                          <td className="py-2.5 pr-3 font-mono font-medium">{anom.date}</td>
                          <td className="py-2.5 pr-3 font-mono">{anom.value.toLocaleString()}</td>
                          <td className="py-2.5 pr-3 font-mono text-[#71717A]">
                            {anom.expected_value.toLocaleString()}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              title={`Statistical Z-Score: ${anom.z_score > 0 ? '+' : ''}${anom.z_score}σ`}
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-help ${
                                isCritical
                                  ? 'bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6]'
                                  : 'bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15]'
                              }`}
                            >
                              {isCritical ? 'Critical' : 'Moderate'}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-mono">
                            {anom.deviation_pct > 0 ? '+' : ''}
                            {anom.deviation_pct}%
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              title={`Detection method: ${anom.detection_method}`}
                              className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F8F9FA] dark:bg-white/[0.06] border border-[#E4E4E7] dark:border-white/[0.08] text-[11px] font-medium cursor-help"
                            >
                              {triggerLabel}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleInvestigate(anom.id, anom.date)}
                            disabled={investigatingId === anom.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#09090B] text-[#FFFFFF] hover:bg-[#09090B]/90 dark:bg-[#FAFAFA] dark:text-[#09090B] dark:hover:bg-[#FAFAFA]/90 transition-colors cursor-pointer"
                          >
                            {investigatingId === anom.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Search className="w-3 h-3" />
                            )}
                            Investigate Root Cause
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);
