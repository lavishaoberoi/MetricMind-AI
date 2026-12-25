import React, { useEffect, useRef } from 'react';
import Plotly from 'plotly.js-dist-min';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { QueryResponse } from '../types';

interface DynamicChartProps {
  result: QueryResponse;
  isDark: boolean;
}

const PALETTE = ['#38BDF8', '#F472B6', '#FACC15', '#09090B', '#0284C7', '#9D174D'];

export const DynamicChart: React.FC<DynamicChartProps> = React.memo(({ result, isDark }) => {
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

    const textColor = isDark ? '#A1A1AA' : '#71717A';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.07)' : '#E4E4E7';
    const primaryInk = isDark ? '#FAFAFA' : '#09090B';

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
          colorscale: [
            [0, '#E0F2FE'],
            [0.5, '#38BDF8'],
            [0.8, '#F472B6'],
            [1, '#09090B'],
          ],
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
            size: 10,
            color: rows.map((_, i) => PALETTE[i % PALETTE.length]),
            line: { width: 1.5, color: isDark ? '#121215' : '#FFFFFF' },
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
          line: { color: '#38BDF8', width: 1.5, shape: 'spline' },
          marker: { size: 4, color: primaryInk },
          fill: 'tozeroy',
          fillcolor: isDark ? 'rgba(56, 189, 248, 0.10)' : 'rgba(224, 242, 254, 0.55)',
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
              i === 0 ? '#38BDF8' : i === 1 ? '#F472B6' : isDark ? '#27272A' : '#09090B'
            ),
            line: { width: 0 },
          },
        },
      ];
    }

    const layout: Record<string, unknown> = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      font: { family: 'Inter, sans-serif', color: textColor, size: 11 },
      margin: { t: 18, r: 16, b: 50, l: 58 },
      xaxis: {
        title: { text: xCol.replace(/_/g, ' '), font: { size: 11, color: textColor } },
        gridcolor: gridColor,
        griddash: 'dot',
        zerolinecolor: gridColor,
        automargin: true,
      },
      yaxis: {
        title: { text: yCol.replace(/_/g, ' '), font: { size: 11, color: textColor } },
        gridcolor: gridColor,
        griddash: 'dot',
        zerolinecolor: gridColor,
        automargin: true,
      },
      hoverlabel: {
        bgcolor: isDark ? '#121215' : '#09090B',
        bordercolor: '#38BDF8',
        font: { family: 'Inter, sans-serif', color: '#FAFAFA', size: 12 },
      },
    };

    Plotly.react(el, traces, layout, { responsive: true, displayModeBar: false });
  }, [rows, columns, chart, isDark]);

  useEffect(() => {
    const el = chartRef.current;
    return () => {
      if (el) Plotly.purge(el);
    };
  }, []);

  const exportPng = async () => {
    if (!chartRef.current) return;
    await Plotly.downloadImage(chartRef.current, {
      format: 'png',
      width: 1100,
      height: 550,
      filename: `metricmind-chart-${Date.now()}`,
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
    a.download = `metricmind-export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!rows.length || columns.length < 2) {
    return (
      <div className="rounded-lg border border-dashed border-[#E4E4E7] dark:border-white/[0.1] p-6 text-center text-xs text-[#71717A]">
        No multi-column chartable data returned for this query.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA]/50 dark:bg-[#09090B]/50 p-3.5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
            Visualization
          </span>
          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] capitalize">
            {chart.type}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={exportPng}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-[#E4E4E7] dark:border-white/[0.1] bg-white dark:bg-[#121215] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#09090B] dark:hover:border-white/30 transition-colors cursor-pointer"
          >
            <Download className="w-3 h-3" />
            PNG
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-[#E4E4E7] dark:border-white/[0.1] bg-white dark:bg-[#121215] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#09090B] dark:hover:border-white/30 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3 h-3" />
            CSV
          </button>
        </div>
      </div>

      <div ref={chartRef} className="w-full h-[310px]" />
    </div>
  );
});
