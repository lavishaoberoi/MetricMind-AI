import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  X,
} from 'lucide-react';
import { fetchPowerBiBundle } from '../api';
import type { PowerBiBundle } from '../types';

interface PowerBiModalProps {
  open: boolean;
  onClose: () => void;
}

export const PowerBiModal: React.FC<PowerBiModalProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<'script' | 'dax' | 'preview'>('script');
  const [bundle, setBundle] = useState<PowerBiBundle | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    fetchPowerBiBundle().then(setBundle).catch(() => setBundle(null));
  }, [open]);

  if (!open) return null;

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/50 backdrop-blur-xs">
      <div className="w-full max-w-4xl rounded-2xl bg-white dark:bg-[#121215] border border-[#E4E4E7] dark:border-white/[0.1] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#FEF9C3] dark:bg-[#FACC15]/15 text-[#854D0E] dark:text-[#FACC15] flex items-center justify-center">
              <LayoutDashboard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                Power BI Integration & Export Hub
              </h3>
              <p className="text-xs text-[#71717A]">
                Sync anomaly-tagged datasets, DAX measures, and live MetricMind tiles to Power BI.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-[#E4E4E7] dark:border-white/[0.08] flex items-center gap-2 bg-[#F8F9FA] dark:bg-[#09090B]">
          {[
            { id: 'script', label: 'Push Dataset Script', icon: <Code2 className="w-3.5 h-3.5" /> },
            { id: 'dax', label: 'DAX & Cleaned Data Export', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
            { id: 'preview', label: 'Embedded Dashboard Preview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'script' | 'dax' | 'preview')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-[#0284C7] dark:border-[#38BDF8] text-[#0284C7] dark:text-[#38BDF8]'
                  : 'border-transparent text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {!bundle ? (
            <div className="py-12 text-center text-xs text-[#71717A]">
              Loading Power BI integration bundle...
            </div>
          ) : tab === 'script' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#71717A]">
                  Tailored Power BI REST API script for{' '}
                  <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">
                    {bundle.dataset_name}
                  </span>{' '}
                  ({bundle.row_count.toLocaleString()} rows + anomaly columns).
                </p>
                <button
                  type="button"
                  onClick={() => copyText('push-script', bundle.push_script)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] cursor-pointer"
                >
                  {copiedId === 'push-script' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === 'push-script' ? 'Copied' : 'Copy Python Script'}
                </button>
              </div>
              <pre className="rounded-xl bg-[#09090B] text-[#38BDF8] p-4 text-xs font-mono overflow-x-auto border border-[#E4E4E7] dark:border-white/[0.1] leading-relaxed">
                {bundle.push_script}
              </pre>
            </div>
          ) : tab === 'dax' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA] dark:bg-[#09090B] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    Anomaly-Tagged Dataset Export (.csv)
                  </h4>
                  <p className="text-[11px] text-[#71717A]">
                    Includes <code className="font-mono">is_anomaly</code>,{' '}
                    <code className="font-mono">anomaly_severity</code>, and{' '}
                    <code className="font-mono">anomaly_trigger</code> columns ready for Power BI Desktop.
                  </p>
                </div>
                <a
                  href="/api/powerbi/export-csv"
                  download="metricmind_powerbi_export.csv"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Tagged CSV
                </a>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                  Auto-Translated DAX Measures (from Business Glossary)
                </h4>
                {bundle.dax_measures.map((m, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] p-3.5 bg-white dark:bg-[#09090B] space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        {m.term}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(`dax-${idx}`, m.dax)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
                      >
                        {copiedId === `dax-${idx}` ? (
                          <Check className="w-3 h-3 text-[#0284C7]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        Copy DAX
                      </button>
                    </div>
                    <pre className="text-[11px] font-mono text-[#0284C7] dark:text-[#38BDF8] overflow-x-auto">
                      {m.dax}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA] dark:bg-[#09090B] p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    Power BI Executive Workspace — Live MetricMind Tile Embed
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15]">
                    LIVE SYNC PREVIEW
                  </span>
                </div>

                {/* Simulated Power BI Corporate KPI Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {bundle.kpis.map((k) => (
                    <div
                      key={k.id}
                      className="rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-3"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-[#71717A] truncate">
                        {k.label}
                      </p>
                      <p className="mt-1 text-base font-bold text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                        {k.format === 'currency'
                          ? `$${Math.round(k.value).toLocaleString()}`
                          : k.format === 'percent'
                          ? `${k.value.toFixed(2)}%`
                          : Math.round(k.value).toLocaleString()}
                      </p>
                      <span className="inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] tabular-nums">
                        {k.growth_pct >= 0 ? '+' : ''}
                        {k.growth_pct}% PoP
                      </span>
                    </div>
                  ))}
                </div>

                {/* Embedded MetricMind Anomaly Feed Tile */}
                <div className="rounded-lg border border-[#F472B6]/40 bg-white dark:bg-[#121215] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9D174D] dark:text-[#F472B6]">
                      <Activity className="w-3.5 h-3.5" />
                      MetricMind Embedded Anomaly Feed ({bundle.anomaly_metric})
                    </span>
                    <span className="text-[10px] font-mono text-[#71717A]">
                      Iframe / Visual Tile
                    </span>
                  </div>
                  <div className="divide-y divide-[#E4E4E7] dark:divide-white/[0.06] text-xs">
                    {bundle.anomalies.map((a) => (
                      <div key={a.id} className="py-1.5 flex items-center justify-between tabular-nums">
                        <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">{a.date}</span>
                        <span className="text-[#71717A]">
                          {a.value.toLocaleString()} (expected {a.expected_value.toLocaleString()})
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6]">
                          {a.deviation_pct > 0 ? '+' : ''}
                          {a.deviation_pct}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
