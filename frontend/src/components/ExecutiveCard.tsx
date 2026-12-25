import React from 'react';
import { Eye, Lightbulb, Target } from 'lucide-react';
import type { ExecutiveInsight } from '../types';

interface ExecutiveCardProps {
  insight: ExecutiveInsight;
  title?: string;
}

export const ExecutiveCard: React.FC<ExecutiveCardProps> = ({
  insight,
  title = 'Executive Recommendation',
}) => {
  return (
    <div className="glass-card rounded-2xl border border-indigo-200/70 dark:border-indigo-500/20 bg-gradient-to-br from-indigo-50/70 via-white/80 to-slate-50/70 dark:from-indigo-950/30 dark:via-slate-900/80 dark:to-slate-900/70 p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-2 h-2 rounded-full bg-indigo-500" />
        <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
          {title}
        </h4>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl p-3 bg-white/80 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 mb-1">
            <Eye className="w-3.5 h-3.5" />
            Observation
          </div>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {insight.observation}
          </p>
        </div>

        <div className="rounded-xl p-3 bg-white/80 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 mb-1">
            <Lightbulb className="w-3.5 h-3.5" />
            Root Cause Hypothesis
          </div>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {insight.root_cause_hypothesis}
          </p>
        </div>

        <div className="rounded-xl p-3 bg-white/80 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-1">
            <Target className="w-3.5 h-3.5" />
            Recommended Action
          </div>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {insight.recommended_action}
          </p>
        </div>
      </div>
    </div>
  );
};
