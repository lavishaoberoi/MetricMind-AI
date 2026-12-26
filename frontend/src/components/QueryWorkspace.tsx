import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Command,
  CornerDownLeft,
  GripVertical,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteNotebookCellApi,
  reorderNotebookCellsApi,
  restoreNotebookCellApi,
  runNlQuery,
  updateNotebookCell,
  verifyAndSaveMetric,
} from '../api';
import type { AISettings, ConversationTurn, QueryResponse } from '../types';
import { DynamicChart } from './DynamicChart';
import { ExecutiveCard } from './ExecutiveCard';
import { HighlightText } from './HighlightText';

export type NotebookFilter = 'all' | 'pinned' | 'verified';

interface QueryWorkspaceProps {
  datasetId: string;
  cells: QueryResponse[];
  onCellsChange: (next: QueryResponse[]) => void;
  suggestedPrompts: string[];
  aiSettings: AISettings;
  isDark: boolean;
  onQueryExecuted: () => void;
  filter: NotebookFilter;
  onFilterChange: (next: NotebookFilter) => void;
  autoQuery?: { id: number; prompt: string } | null;
}

export const QueryWorkspace: React.FC<QueryWorkspaceProps> = ({
  datasetId,
  cells,
  onCellsChange,
  suggestedPrompts,
  aiSettings,
  isDark,
  onQueryExecuted,
  filter,
  onFilterChange,
  autoQuery = null,
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conversationContext, setConversationContext] = useState<ConversationTurn[]>([]);
  const [verifiedMap, setVerifiedMap] = useState<Record<number, boolean>>({});
  const [openSqlMap, setOpenSqlMap] = useState<Record<number, boolean>>({});
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [boardCopied, setBoardCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [undoToast, setUndoToast] = useState<{
    cell: QueryResponse;
    index: number;
    datasetId: string;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setConversationContext([]);
    setEditingIdx(null);
    setError(null);
    setVerifiedMap({});
    setSearchQuery('');
  }, [datasetId]);

  const lastAutoIdRef = useRef<number>(0);
  useEffect(() => {
    if (autoQuery && autoQuery.id !== lastAutoIdRef.current) {
      lastAutoIdRef.current = autoQuery.id;
      submitQuery(autoQuery.prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoQuery]);

  // Cmd+K / Ctrl+K focus shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const submitQuery = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setPendingQuestion(trimmed);
    setError(null);
    try {
      const res = await runNlQuery(trimmed, aiSettings, conversationContext);
      setQuestion('');
      onCellsChange([res, ...cells]);
      setConversationContext((prev) =>
        [...prev, { question: trimmed, sql: res.sql }].slice(-3)
      );
      onQueryExecuted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute query');
    } finally {
      setPendingQuestion(null);
      setLoading(false);
    }
  };

  const handleVerifySave = async (idx: number, item: QueryResponse) => {
    setError(null);
    try {
      await verifyAndSaveMetric(item);
      if (item.id) {
        await updateNotebookCell(datasetId, item.id, { verified: true });
      }
      setVerifiedMap((prev) => ({ ...prev, [idx]: true }));
      onCellsChange(
        cells.map((c, i) => (i === idx ? { ...c, verified: true } : c))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to verify and save metric');
    }
  };

  const handleTogglePin = async (idx: number, item: QueryResponse) => {
    const nextPinned = !item.pinned;
    if (item.id) {
      await updateNotebookCell(datasetId, item.id, { pinned: nextPinned });
    }
    onCellsChange(
      cells.map((c, i) => (i === idx ? { ...c, pinned: nextPinned } : c))
    );
  };

  const startEdit = (idx: number, item: QueryResponse) => {
    setEditingIdx(idx);
    setDraftTitle(item.title || item.question);
    setDraftNote(item.note || '');
  };

  const saveEdit = async (idx: number, item: QueryResponse) => {
    if (item.id) {
      await updateNotebookCell(datasetId, item.id, {
        title: draftTitle.trim() || item.question,
        note: draftNote.trim(),
      });
    }
    onCellsChange(
      cells.map((c, i) =>
        i === idx
          ? { ...c, title: draftTitle.trim() || item.question, note: draftNote.trim() }
          : c
      )
    );
    setEditingIdx(null);
  };

  const handleCopyMarkdown = async (idx: number, item: QueryResponse) => {
    const md = [
      `### ${item.title || item.question}`,
      item.note ? `> Note: ${item.note}` : '',
      `- **Observation:** ${item.insight.observation}`,
      `- **Root Cause Hypothesis:** ${item.insight.root_cause_hypothesis}`,
      `- **Recommended Action:** ${item.insight.recommended_action}`,
      '',
      '```sql',
      item.sql,
      '```',
    ]
      .filter(Boolean)
      .join('\n');
    await navigator.clipboard.writeText(md);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1600);
  };

  const handleDeleteCell = async (idx: number, item: QueryResponse) => {
    const next = cells.filter((_, i) => i !== idx);
    onCellsChange(next);
    if (item.id) {
      await deleteNotebookCellApi(datasetId, item.id).catch(() => {});
    }
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast({ cell: item, index: idx, datasetId });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
    }, 5000);
  };

  const handleUndoDelete = async () => {
    if (!undoToast) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const { cell, index, datasetId: targetDs } = undoToast;
    setUndoToast(null);
    if (targetDs === datasetId) {
      const next = [...cells];
      next.splice(Math.min(index, next.length), 0, cell);
      onCellsChange(next);
    }
    if (cell.id) {
      await restoreNotebookCellApi(targetDs, cell, index).catch(() => {});
    }
  };

  const handleReorder = async (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || toIdx >= cells.length) return;
    const next = [...cells];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onCellsChange(next);
    const ids = next.map((c) => c.id).filter((id): id is string => Boolean(id));
    if (ids.length > 0) {
      await reorderNotebookCellsApi(datasetId, ids).catch(() => {});
    }
  };

  const pinnedCells = cells.filter((c) => !!c.pinned);
  const verifiedCells = cells.filter((c) => !!c.verified);
  const tabFiltered =
    filter === 'pinned' ? pinnedCells : filter === 'verified' ? verifiedCells : cells;

  const qLower = searchQuery.trim().toLowerCase();
  const visibleCells = qLower
    ? tabFiltered.filter((c) => {
        const haystack = [
          c.title,
          c.question,
          c.note,
          c.sql,
          c.insight?.observation,
          c.insight?.root_cause_hypothesis,
          c.insight?.recommended_action,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(qLower);
      })
    : tabFiltered;

  const handleCopyBoardMarkdown = async () => {
    const md = pinnedCells
      .map((item, i) =>
        [
          `## ${i + 1}. ${item.title || item.question}`,
          item.note ? `> **Analyst Note:** ${item.note}` : '',
          `- **Observation:** ${item.insight.observation}`,
          `- **Root Cause Hypothesis:** ${item.insight.root_cause_hypothesis}`,
          `- **Recommended Action:** ${item.insight.recommended_action}`,
          '',
          '```sql',
          item.sql,
          '```',
        ]
          .filter(Boolean)
          .join('\n')
      )
      .join('\n\n---\n\n');
    await navigator.clipboard.writeText(md || '# Pinned Insights\n\nNo pinned insights yet.');
    setBoardCopied(true);
    setTimeout(() => setBoardCopied(false), 1800);
  };

  return (
    <div className="relative space-y-5">
      {/* Segmented Filter Tabs + Instant Search + Thread Context Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#121215] border border-[#E4E4E7] dark:border-white/[0.08]">
            {[
              { id: 'all' as const, label: 'All Cells', count: cells.length },
              { id: 'pinned' as const, label: 'Pinned Insights', count: pinnedCells.length },
              { id: 'verified' as const, label: 'Verified Metrics', count: verifiedCells.length },
            ].map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onFilterChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                      : 'text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-[#F8F9FA] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Instant Keyword Search Bar + Match Counter */}
          <div className="flex items-center gap-2">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search cells..."
                className="w-44 sm:w-56 pl-8 pr-7 py-1.5 rounded-xl text-xs bg-white dark:bg-[#121215] border border-[#E4E4E7] dark:border-white/[0.08] text-[#09090B] dark:text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none focus:border-[#09090B] dark:focus:border-[#38BDF8]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  title="Clear search"
                  className="absolute right-2 p-0.5 rounded text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            {qLower && (
              <span className="px-2.5 py-1 rounded-full border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] text-[11px] font-mono text-[#71717A] tabular-nums">
                Showing{' '}
                <strong className="text-[#09090B] dark:text-[#FAFAFA]">
                  {visibleCells.length}
                </strong>{' '}
                of {tabFiltered.length} {tabFiltered.length === 1 ? 'cell' : 'cells'}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {filter === 'pinned' && pinnedCells.length > 0 && (
            <button
              type="button"
              onClick={handleCopyBoardMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] cursor-pointer"
            >
              <Share2 className="w-3 h-3" />
              {boardCopied ? 'Copied Board!' : 'Copy Board as Markdown'}
            </button>
          )}
          <span className="px-2.5 py-1 rounded-full border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] font-mono text-[11px] text-[#71717A] tabular-nums">
            Context: <strong className="text-[#09090B] dark:text-[#FAFAFA]">{conversationContext.length}/3 turns</strong>
          </span>
          {conversationContext.length > 0 && (
            <button
              type="button"
              onClick={() => setConversationContext([])}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              New Thread
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-[#FCE7F3] dark:bg-[#F472B6]/15 border border-[#F472B6]/40 px-4 py-2.5 text-xs font-medium text-[#9D174D] dark:text-[#F472B6]">
          {error}
        </div>
      )}

      {/* Hex-Style Analytical Notebook Cells */}
      {pendingQuestion && (
        <article className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] border-l-[3px] border-l-[#38BDF8] bg-white dark:bg-[#121215] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#F8F9FA] dark:bg-white/[0.06] text-[#71717A] border border-[#E4E4E7] dark:border-white/[0.08]">
                  CELL {cells.length + 1}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Translating to DuckDB SQL...
                </span>
              </div>
              <h3 className="text-base font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
                {pendingQuestion}
              </h3>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="h-16 rounded-lg bg-[#FEF9C3]/60 dark:bg-[#FACC15]/10 animate-pulse" />
            <div className="h-16 rounded-lg bg-[#FEF9C3]/60 dark:bg-[#FACC15]/10 animate-pulse" />
            <div className="h-16 rounded-lg bg-[#FEF9C3]/60 dark:bg-[#FACC15]/10 animate-pulse" />
          </div>
          <div className="h-56 rounded-xl bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.08] animate-pulse" />
        </article>
      )}

      {visibleCells.length === 0 && !pendingQuestion ? (
        <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-white/[0.1] bg-white dark:bg-[#121215] p-10 text-center">
          <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] dark:bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center mx-auto mb-3">
            <Sparkles className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            {qLower
              ? `No cells matching "${searchQuery}"`
              : filter === 'pinned'
              ? 'No Pinned Insights Yet'
              : filter === 'verified'
              ? 'No Verified Metrics Yet'
              : 'Interactive Analytics Notebook'}
          </h3>
          <p className="mt-1 text-xs text-[#71717A] max-w-md mx-auto leading-relaxed">
            {qLower
              ? 'Try clearing your search or switching back to All Cells.'
              : filter === 'pinned'
              ? 'Click the Pin button on any analytical card to bookmark it to your executive presentation board.'
              : filter === 'verified'
              ? 'Click Verify & Save Metric on any analytical card to cache it for 0ms instant future lookups.'
              : 'MetricMind translates plain-English questions into read-only DuckDB SQL using schema-only metadata (Zero-Row Exposure), renders interactive charts, and generates executive recommendations.'}
          </p>
          {filter === 'all' && !qLower && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {suggestedPrompts.map((sq) => (
                <button
                  key={sq}
                  type="button"
                  onClick={() => submitQuery(sq)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#09090B] dark:hover:border-[#38BDF8] transition-colors cursor-pointer"
                >
                  {sq}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {visibleCells.map((item) => {
            const idx = cells.indexOf(item);
            const sqlOpen = !!openSqlMap[idx];
            const cellNumber = cells.length - idx;
            const isEditing = editingIdx === idx;
            return (
              <article
                key={item.id || idx}
                draggable={!qLower && filter === 'all'}
                onDragStart={() => setDraggedIdx(idx)}
                onDragOver={(e) => {
                  if (draggedIdx !== null) {
                    e.preventDefault();
                    setDragOverIdx(idx);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedIdx !== null && draggedIdx !== idx) {
                    handleReorder(draggedIdx, idx);
                  }
                  setDraggedIdx(null);
                  setDragOverIdx(null);
                }}
                onDragEnd={() => {
                  setDraggedIdx(null);
                  setDragOverIdx(null);
                }}
                className={`rounded-xl border border-l-[3px] border-l-[#38BDF8] bg-white dark:bg-[#121215] p-5 space-y-4 transition-all ${
                  dragOverIdx === idx && draggedIdx !== idx
                    ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/40'
                    : 'border-[#E4E4E7] dark:border-white/[0.08]'
                } ${draggedIdx === idx ? 'opacity-60' : ''}`}
              >
                {/* Notebook Cell Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  {/* Drag Handle + Quick Up/Down Reorder */}
                  <div className="flex items-center gap-1 pt-0.5 shrink-0">
                    <span
                      title="Drag to reorder cell"
                      className="p-1 rounded text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] cursor-grab active:cursor-grabbing"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                    <div className="flex flex-col">
                      <button
                        type="button"
                        onClick={() => handleReorder(idx, idx - 1)}
                        disabled={idx === 0}
                        title="Move cell up"
                        className="p-0.5 rounded text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReorder(idx, idx + 1)}
                        disabled={idx === cells.length - 1}
                        title="Move cell down"
                        className="p-0.5 rounded text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#F8F9FA] dark:bg-white/[0.06] text-[#71717A] border border-[#E4E4E7] dark:border-white/[0.08]">
                        CELL {cellNumber}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] tabular-nums">
                        <CheckCircle2 className="w-3 h-3" />
                        {item.data.row_count} rows · {item.data.execution_ms} ms
                      </span>
                      {item.verified && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15] border border-[#FACC15]/50">
                          <ShieldCheck className="w-3 h-3" />
                          Verified Metric (0ms LLM Latency)
                        </span>
                      )}
                      {item.pinned && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6]">
                          Pinned
                        </span>
                      )}
                      {qLower && item.sql.toLowerCase().includes(qLower) && !sqlOpen && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                          <Code2 className="w-3 h-3" />
                          Matched in SQL
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-[#71717A]">
                        {item.provider_used} · {item.attempts}/3 attempts
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="mt-2 space-y-2 max-w-xl">
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          placeholder="Insight title..."
                          className="w-full px-2.5 py-1.5 rounded-lg text-sm font-semibold bg-[#F8F9FA] dark:bg-[#09090B] border border-[#0284C7] text-[#09090B] dark:text-[#FAFAFA]"
                        />
                        <input
                          type="text"
                          value={draftNote}
                          onChange={(e) => setDraftNote(e.target.value)}
                          placeholder="Add analyst note..."
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => saveEdit(idx, item)}
                            className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] cursor-pointer"
                          >
                            Save Note
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIdx(null)}
                            className="px-2.5 py-1 rounded-md text-[11px] text-[#71717A] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <h3 className="text-base font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
                          <HighlightText
                            text={item.title || item.question}
                            query={searchQuery}
                          />
                        </h3>
                        {item.note && (
                          <p className="mt-1 text-xs text-[#71717A] italic">
                            Note: <HighlightText text={item.note} query={searchQuery} />
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  {/* Verify, Pin, Edit, Share + Collapsible SQL */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(idx, item)}
                      title="Edit Title / Note"
                      className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#09090B] text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePin(idx, item)}
                      title={item.pinned ? 'Unpin Insight' : 'Pin Insight'}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        item.pinned
                          ? 'bg-[#FEF9C3] text-[#854D0E] border-[#FACC15]/70 dark:bg-[#FACC15]/20 dark:text-[#FACC15] dark:border-[#FACC15]/40'
                          : 'border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#09090B] text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      <Bookmark
                        className="w-3.5 h-3.5"
                        fill={item.pinned ? 'currentColor' : 'none'}
                      />
                      {item.pinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyMarkdown(idx, item)}
                      title="Copy Insight Markdown"
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#09090B] text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] cursor-pointer"
                    >
                      <Share2 className="w-3 h-3" />
                      {copiedIdx === idx ? 'Copied' : 'Share'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifySave(idx, item)}
                      disabled={!!verifiedMap[idx] || !!item.verified}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        verifiedMap[idx] || item.verified
                          ? 'bg-[#FEF9C3] text-[#854D0E] border-[#FACC15]/60 dark:bg-[#FACC15]/15 dark:text-[#FACC15] dark:border-[#FACC15]/30'
                          : 'bg-white dark:bg-[#09090B] border-[#E4E4E7] dark:border-white/[0.08] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#09090B] dark:hover:border-white/30'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {verifiedMap[idx] || item.verified ? 'Verified & Saved' : 'Verify & Save Metric'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenSqlMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#09090B] dark:hover:border-white/30 transition-colors cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                      SQL & Execution Metadata
                      {sqlOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteCell(idx, item)}
                      title="Delete cell"
                      className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#09090B] text-[#71717A] hover:bg-[#FCE7F3] hover:text-[#9D174D] hover:border-[#F472B6]/40 dark:hover:bg-[#F472B6]/15 dark:hover:text-[#F472B6] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {sqlOpen && (
                  <div className="rounded-lg bg-[#09090B] text-[#FAFAFA] p-3.5 border border-[#E4E4E7] dark:border-white/[0.1] space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#71717A]">
                      <span>DUCKDB READ-ONLY QUERY</span>
                      <span>MODE: {item.mode.toUpperCase()}</span>
                    </div>
                    <pre className="text-xs font-mono text-[#38BDF8] overflow-x-auto leading-relaxed">
                      <HighlightText text={item.sql} query={searchQuery} />
                    </pre>
                  </div>
                )}

                {/* Warm Yellow Executive Recommendation Callout */}
                <ExecutiveCard insight={item.insight} searchQuery={searchQuery} />

                {/* Interactive Plotly Chart */}
                <DynamicChart result={item} isDark={isDark} />

                {/* Tabular Data Preview */}
                {item.data.rows.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-[#E4E4E7] dark:border-white/[0.08]">
                    <table className="w-full text-xs text-left border-collapse tabular-nums">
                      <thead className="bg-[#F8F9FA] dark:bg-[#09090B] text-[#71717A] border-b border-[#E4E4E7] dark:border-white/[0.08]">
                        <tr>
                          {item.data.columns.map((col) => (
                            <th key={col} className="px-3 py-2 font-semibold font-mono text-[11px]">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E4E7] dark:divide-white/[0.06]">
                        {item.data.rows.slice(0, 10).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className="text-[#09090B] dark:text-[#FAFAFA] hover:bg-[#F8F9FA] dark:hover:bg-white/[0.02]"
                          >
                            {item.data.columns.map((col) => (
                              <td key={col} className="px-3 py-1.5 font-mono text-[11px]">
                                {typeof row[col] === 'number'
                                  ? Number(row[col]).toLocaleString(undefined, {
                                      maximumFractionDigits: 2,
                                    })
                                  : String(row[col] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Pinned Floating Command-Palette Prompt Bar */}
      <div className="sticky bottom-4 z-20 pt-2">
        <div className="max-w-4xl mx-auto rounded-2xl border border-[#E4E4E7] dark:border-white/[0.12] bg-white/95 dark:bg-[#121215]/95 backdrop-blur-md shadow-[0_12px_40px_-10px_rgba(9,9,11,0.14)] p-2.5">
          {/* Pill Suggestions */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 px-1">
            {suggestedPrompts.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => submitQuery(sq)}
                className="shrink-0 text-[11px] px-2.5 py-1 rounded-full border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA] dark:bg-[#09090B] text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] hover:border-[#09090B] dark:hover:border-white/30 transition-colors cursor-pointer"
              >
                {sq}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuery(question);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1 flex items-center">
              <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#E4E4E7] dark:border-white/[0.1] bg-[#F8F9FA] dark:bg-[#09090B] text-[10px] font-mono text-[#71717A] ml-2">
                <Command className="w-2.5 h-2.5" />K
              </span>
              <input
                ref={inputRef}
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask MetricMind anything in plain English..."
                className="w-full px-3 py-2 text-sm bg-transparent text-[#09090B] dark:text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#09090B] text-[#FFFFFF] hover:bg-[#09090B]/90 dark:bg-[#FAFAFA] dark:text-[#09090B] dark:hover:bg-[#FAFAFA]/90 disabled:opacity-40 transition-all cursor-pointer shrink-0"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CornerDownLeft className="w-3.5 h-3.5" />
              )}
              Run Analysis
            </button>
          </form>
        </div>
      </div>

      {/* 5-Second Undo Delete Toast */}
      {undoToast && (
        <div className="fixed bottom-24 right-6 z-40 rounded-xl border border-[#E4E4E7] dark:border-white/[0.12] bg-[#09090B] text-[#FAFAFA] dark:bg-[#121215] px-4 py-2.5 shadow-xl flex items-center gap-3 text-xs">
          <span>Cell deleted</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="font-semibold text-[#38BDF8] hover:underline cursor-pointer"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={() => setUndoToast(null)}
            className="text-[#71717A] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
