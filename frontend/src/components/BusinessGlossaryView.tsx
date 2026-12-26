import React, { useEffect, useState } from 'react';
import { BookOpen, Check, Plus, Trash2 } from 'lucide-react';
import {
  createGlossaryTerm,
  deleteGlossaryTerm,
  fetchGlossary,
  toggleGlossaryTerm,
} from '../api';
import type { GlossaryTerm } from '../types';

interface BusinessGlossaryViewProps {
  datasetId?: string;
}

export const BusinessGlossaryView: React.FC<BusinessGlossaryViewProps> = ({
  datasetId = '',
}) => {
  const [terms, setTerms] = useState<GlossaryTerm[]>([]);
  const [term, setTerm] = useState('');
  const [formula, setFormula] = useState('');
  const [sqlExpr, setSqlExpr] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchGlossary().then(setTerms).catch(() => setTerms([]));
  }, [datasetId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim() || !formula.trim() || saving) return;
    setSaving(true);
    try {
      const created = await createGlossaryTerm({
        term,
        formula,
        sql_expression: sqlExpr,
        description,
      });
      setTerms((prev) => [...prev, created]);
      setTerm('');
      setFormula('');
      setSqlExpr('');
      setDescription('');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: string) => {
    const updated = await toggleGlossaryTerm(id);
    setTerms((prev) => prev.map((t) => (t.id === id ? updated : t)));
  };

  const handleDelete = async (id: string) => {
    await deleteGlossaryTerm(id);
    setTerms((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#E0F2FE] dark:bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              Business Metrics — Semantic Glossary
            </h2>
            <p className="text-xs text-[#71717A]">
              Define company-standard KPI formulas in plain English. Active rules are automatically
              enforced in every AI-generated SQL query.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15] tabular-nums">
          {terms.filter((t) => t.active && t.compatible !== false).length} Compatible Active Rules
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Add New Business Metric Form */}
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-5 space-y-3.5 h-fit"
        >
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
            Add Business Definition
          </h3>

          <div>
            <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
              Metric Name
            </label>
            <input
              type="text"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="e.g., Net Revenue"
              className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#09090B] dark:focus:border-[#38BDF8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
              Plain-English Formula / Rule
            </label>
            <input
              type="text"
              value={formula}
              onChange={(e) => setFormula(e.target.value)}
              placeholder="e.g., Revenue - Refunds"
              className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#09090B] dark:focus:border-[#38BDF8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
              SQL Expression (Optional)
            </label>
            <input
              type="text"
              value={sqlExpr}
              onChange={(e) => setSqlExpr(e.target.value)}
              placeholder="e.g., SUM(revenue - refunds)"
              className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#09090B] dark:focus:border-[#38BDF8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
              Business Context
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description for analysts..."
              className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#09090B] dark:focus:border-[#38BDF8]"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !term.trim() || !formula.trim()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold bg-[#09090B] text-[#FFFFFF] hover:bg-[#09090B]/90 dark:bg-[#FAFAFA] dark:text-[#09090B] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Metric Rule
          </button>
        </form>

        {/* Glossary Dictionary Cards */}
        <div className="lg:col-span-2 space-y-3">
          {terms.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-4 transition-colors ${
                item.active
                  ? 'border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215]'
                  : 'border-[#E4E4E7]/60 dark:border-white/[0.04] bg-[#F8F9FA] dark:bg-[#09090B] opacity-65'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      {item.term}
                    </h4>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                      {item.formula}
                    </span>
                    {item.compatible !== false ? (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                        ✓ Compatible with active dataset
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15] border border-[#FACC15]/40">
                        Inactive • Requires: {(item.missing_columns || []).join(', ')}
                      </span>
                    )}
                  </div>
                  {item.description && (
                    <p className="text-xs text-[#71717A]">{item.description}</p>
                  )}
                  <p className="text-[11px] font-mono text-[#71717A] pt-1">
                    SQL: <span className="text-[#09090B] dark:text-[#FAFAFA]">{item.sql_expression}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggle(item.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      item.active
                        ? 'bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15]'
                        : 'bg-[#F8F9FA] dark:bg-white/[0.06] text-[#71717A] border border-[#E4E4E7] dark:border-white/[0.08]'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    {item.active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    title="Delete rule"
                    className="p-1.5 rounded-lg text-[#71717A] hover:text-[#9D174D] dark:hover:text-[#F472B6] hover:bg-[#FCE7F3]/50 dark:hover:bg-[#F472B6]/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
