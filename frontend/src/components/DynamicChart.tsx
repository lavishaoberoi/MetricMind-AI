import React, { useEffect, useRef } from 'react';
import Plotly from 'plotly.js-dist-min';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { QueryResponse } from '../types';

interface DynamicChartProps {
  result: QueryResponse;
  isDark: boolean;
}

export const DynamicChart: React.FC<DynamicChartProps> = ({ result, isDark }) => {
  const chartRef = useRef<HTMLDivElement | null>(null);
  const { rows, columns } = result.data;
  const { chart } = result;

  useEffect(() => {
    const el = chartRef.current;
    if (!el || !rows.length || columns.length < 2) return;

    const xCol = chart.x_col && columns.includes(chart.x_col) ? chart.x_col : columns[0];
    const yCol =
      chart.y_col && columns.includes(chart.y_col)
        ? chart.y_col
        : columns.find((c) => c !== xCol && typeof rows[0][c] === 'number') || columns[1];

    const textColor = isDark ? '#cbd5e1' : '#334155';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(100, 116, 139, 0.15)';

    let traces: unknown[] = [];
    const chartType = chart.type || 'bar';

    if (chartType === 'heatmap' && columns.length >= 3) {
      const zCol = chart.z_col && columns.includes(chart.z_col) ? chart.z_col : columns[2];
      const xVals = Array.from(new Set(rows.map((r) => String(r[xCol]))));
      const yVals = Array.from(new Set(rows.map((r) => String(r[yCol]))));
      const zMatrix = yVals.map((yv) =>
        xVals.map((xv) => {
          const match = rows.find((r) => String(r[xCol]) === xv && String(r[yCol]) === yv);
          return match ? Number(match[zCol] ?? 0) : 0;
        })
      );
      traces = [
        {
          type: 'heatmap',
          x: xVals,
          y: yVals,
          z: zMatrix,
          colorscale: 'Viridis',
          hoverongaps: false,
        },
      ];
    } else if (chartType === 'scatter') {
      traces = [
        {
          type: 'scatter',
          mode: 'markers',
          x: rows.map((r) => r[xCol]),
          y: rows.map((r) => Number(r[yCol] ?? 0)),
          text: chart.label_col ? rows.map((r) => String(r[chart.label_col!] ?? '')) : undefined,
          marker: {
            size: 11,
            color: '#6366f1',
            line: { width: 1, color: '#ffffff' },
          },
        },
      ];
    } else if (chartType === 'line') {
      traces = [
        {
          type: 'scatter',
          mode: 'lines+markers',
          x: rows.map((r) => r[xCol]),
          y: rows.map((r) => Number(r[yCol] ?? 0)),
          line: { color: '#6366f1', width: 2.5, shape: 'spline' },
          marker: { size: 5, color: '#818cf8' },
          fill: 'tozeroy',
          fillcolor: isDark ? 'rgba(99, 102, 241, 0.14)' : 'rgba(99, 102, 241, 0.10)',
        },
      ];
    } else {
      traces = [
        {
          type: 'bar',
          x: rows.map((r) => String(r[xCol])),
          y: rows.map((r) => Number(r[yCol] ?? 0)),
          marker: {
            color: rows.map((_, i) =>
              i === 0 ? '#6366f1' : isDark ? 'rgba(99, 102, 241, 0.65)' : 'rgba(79, 70, 229, 0.72)'
            ),
            line: { width: 0 },
          },
        },
      ];
    }

    const layout: Record<string, unknown> = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      font: { family: 'Inter, sans-serif', color: textColor, size: 12 },
      margin: { t: 24, r: 20, b: 56, l: 64 },
      xaxis: {
        title: xCol.replace(/_/g, ' '),
        gridcolor: gridColor,
        zerolinecolor: gridColor,
        automargin: true,
      },
      yaxis: {
        title: yCol.replace(/_/g, ' '),
        gridcolor: gridColor,
        zerolinecolor: gridColor,
        automargin: true,
      },
      hoverlabel: {
        bgcolor: isDark ? '#0f172a' : '#ffffff',
        bordercolor: '#6366f1',
        font: { color: isDark ? '#f8fafc' : '#0f172a' },
      },
    };

    Plotly.react(el, traces, layout, { responsive: true, displayModeBar: false });

    return () => {
      Plotly.purge(el);
    };
  }, [rows, columns, chart, isDark]);

  const exportPng = async () => {
    if (!chartRef.current) return;
    await Plotly.downloadImage(chartRef.current, {
      format: 'png',
      width: 1100,
      height: 550,
      filename: `querypulse-chart-${Date.now()}`,
    });
  };

  const exportCsv = () => {
    if (!rows.length) return;
    const header = columns.join(',');
    const body = rows
      .map((r) =>
        columns
          .map((c) => {
            const val = r[c] ?? '';
            const str = String(val).replace(/"/g, '""');
            return str.includes(',') || str.includes('"') ? `"${str}"` : str;
          })
          .join(',')
      )
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `querypulse-export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!rows.length || columns.length < 2) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
        No multi-column chartable data returned for this query.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Interactive Visualization
          </span>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 capitalize">
            {chart.type}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportPng}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            PNG
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      <div ref={chartRef} className="w-full h-[340px]" />
    </div>
  );
};
