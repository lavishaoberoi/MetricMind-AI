import React, { useState } from 'react';
import {
  Code2,
  Loader2,
  Send,
  Sparkles,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { runNlQuery } from '../api';
import type { AISettings, QueryResponse } from '../types';
import { DynamicChart } from './DynamicChart';
import { ExecutiveCard } from './ExecutiveCard';

interface QueryWorkspaceProps {
  aiSettings: AISettings;
  isDark: boolean;
  onQueryExecuted: () => void;
}

const SUGGESTED_QUESTIONS = [
  'Show total revenue by region',
  'What is the monthly revenue trend over time?',
  'Compare average churn by product category',
  'Show revenue heatmap by region and channel',
  'Compare CAC vs revenue across channels',
];

export const QueryWorkspace: React.FC<QueryWorkspaceProps> = ({
  aiSettings,
  isDark,
  onQueryExecuted,
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QueryResponse[]>([]);
  const [openSqlMap, setOpenSqlMap] = useState<Record<number, boolean>>({});

  const submitQuery = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);
    try {
      const res = await runNlQuery(trimmed, aiSettings);
      setHistory((prev) => [res, ...prev]);
      setQuestion('');
      onQueryExecuted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute query');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Conversational Prompt Bar */}
      <div className="glass-card rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/75 p-4 shadow-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuery(question);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Sparkles className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a business question in plain English (e.g., 'Show total revenue by region')..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-sm transition-colors cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Run Analysis
          </button>
        </form>

        {/* Suggested Prompts */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            Quick Prompts:
          </span>
          {SUGGESTED_QUESTIONS.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => submitQuery(sq)}
              className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300 border border-transparent hover:border-indigo-300/50 transition-colors cursor-pointer"
            >
              {sq}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-3 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}
      </div>

      {/* Results Stream */}
      {history.length === 0 ? (
        <div className="glass-card rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-10 text-center">
          <Sparkles className="w-8 h-8 text-indigo-500 mx-auto mb-3 opacity-80" />
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Ask anything about your business data
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            QueryPulse translates your question into a read-only DuckDB SQL query using schema-only
            metadata (Zero-Row Exposure), auto-generates an interactive chart, and delivers an
            executive recommendation.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {history.map((item, idx) => {
            const sqlOpen = !!openSqlMap[idx];
            return (
              <article
                key={idx}
                className="glass-card rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-5 space-y-4 shadow-sm"
              >
                {/* Header + View Generated SQL Badge */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {item.question}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {item.data.row_count} rows in {item.data.execution_ms} ms
                      </span>
                      <span>·</span>
                      <span>
                        Provider: <strong className="uppercase">{item.provider_used}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Self-correction attempts: <strong>{item.attempts}/3</strong>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setOpenSqlMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5 text-indigo-500" />
                    View Generated SQL
                    {sqlOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {sqlOpen && (
                  <pre className="rounded-xl bg-slate-950 text-emerald-300 p-3.5 text-xs font-mono overflow-x-auto border border-slate-800">
                    {item.sql}
                  </pre>
                )}

                {/* Executive Recommendation Card */}
                <ExecutiveCard insight={item.insight} />

                {/* Interactive Chart */}
                <DynamicChart result={item} isDark={isDark} />

                {/* Compact Data Table Preview */}
                {item.data.rows.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                        <tr>
                          {item.data.columns.map((col) => (
                            <th key={col} className="px-3 py-2 font-semibold font-mono">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {item.data.rows.slice(0, 12).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className="text-slate-700 dark:text-slate-300 hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                          >
                            {item.data.columns.map((col) => (
                              <td key={col} className="px-3 py-1.5 font-mono">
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
    </div>
  );
};
