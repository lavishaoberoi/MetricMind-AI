import React, { useState } from 'react';
import {
  Bookmark,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderKanban,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DatasetSummary } from '../types';

interface DatasetsViewProps {
  datasets: DatasetSummary[];
  activeDatasetId: string;
  onActivate: (datasetId: string, openPinned?: boolean) => void;
  onRename: (datasetId: string, name: string) => Promise<void>;
  onDelete: (datasetId: string) => Promise<void>;
  onUploadFile: (file: File) => void;
}

export const DatasetsView: React.FC<DatasetsViewProps> = ({
  datasets,
  activeDatasetId,
  onActivate,
  onRename,
  onDelete,
  onUploadFile,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const startRename = (d: DatasetSummary) => {
    setEditingId(d.id);
    setDraftName(d.name);
  };

  const commitRename = async (datasetId: string) => {
    if (draftName.trim()) {
      await onRename(datasetId, draftName.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      {/* Header + Upload CTA */}
      <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#E0F2FE] dark:bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center">
            <FolderKanban className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              Datasets & Saved Work
            </h2>
            <p className="text-xs text-[#71717A]">
              Every uploaded CSV/Excel file and its analytical notebook cells are preserved
              side-by-side. Switch workspaces in 1 click without losing any insights.
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#09090B] text-[#FFFFFF] hover:bg-[#09090B]/90 dark:bg-[#FAFAFA] dark:text-[#09090B] cursor-pointer">
          <Upload className="w-3.5 h-3.5" />
          Upload New Dataset
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadFile(f);
            }}
          />
        </label>
      </div>

      {/* Dataset Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {datasets.map((d) => {
          const isActive = d.id === activeDatasetId;
          const dateLabel = new Date(d.created_at).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });

          return (
            <div
              key={d.id}
              className={`rounded-xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                isActive
                  ? 'border-[#0284C7] dark:border-[#38BDF8] bg-white dark:bg-[#121215] ring-1 ring-[#38BDF8]/30'
                  : 'border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileSpreadsheet className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                    {editingId === d.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          className="px-2 py-1 text-xs rounded border border-[#0284C7] bg-[#F8F9FA] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(d.id)}
                          className="p-1 rounded bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <h3 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA] truncate">
                        {d.name}
                      </h3>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isActive && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                        Active
                      </span>
                    )}
                    {d.is_sample && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15]">
                        Sample
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[#71717A] tabular-nums">
                  <span>{d.row_count.toLocaleString()} rows</span>
                  <span>·</span>
                  <span>{d.column_count} columns</span>
                  <span>·</span>
                  <span>Added {dateLabel}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.08] text-[11px] font-mono text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                    {d.cell_count} saved {d.cell_count === 1 ? 'cell' : 'cells'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEF9C3] dark:bg-[#FACC15]/15 text-[#854D0E] dark:text-[#FACC15] text-[11px] font-semibold tabular-nums">
                    <Bookmark className="w-3 h-3" fill="currentColor" />
                    {d.pinned_count || 0} pinned
                  </span>
                </div>

                {d.pinned_titles && d.pinned_titles.length > 0 && (
                  <div className="rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA] dark:bg-[#09090B] p-2.5 space-y-1.5">
                    {d.pinned_titles.map((pt) => (
                      <div
                        key={pt.id}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="truncate text-[#09090B] dark:text-[#FAFAFA] font-medium">
                          • {pt.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => onActivate(d.id, true)}
                          className="shrink-0 text-[10px] font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          Jump to Insight →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-[#E4E4E7] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onActivate(d.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] hover:opacity-90 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Workspace
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startRename(d)}
                    title="Rename dataset"
                    className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href={`/api/datasets/${encodeURIComponent(d.id)}/export?format=md`}
                    download={`${d.id}_report.md`}
                    title="Export Markdown Report"
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] text-[11px] font-medium text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                  >
                    <Download className="w-3 h-3" />
                    MD
                  </a>
                  <a
                    href={`/api/datasets/${encodeURIComponent(d.id)}/export?format=json`}
                    download={`${d.id}_report.json`}
                    title="Export JSON Report"
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] text-[11px] font-medium text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                  >
                    <Download className="w-3 h-3" />
                    JSON
                  </a>
                  {!d.is_sample && (
                    <button
                      type="button"
                      onClick={() => onDelete(d.id)}
                      title="Delete dataset"
                      className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] text-[#71717A] hover:text-[#9D174D] dark:hover:text-[#F472B6] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
