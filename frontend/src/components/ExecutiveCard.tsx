import React from 'react';
import { Eye, Lightbulb, Target } from 'lucide-react';
import type { ExecutiveInsight } from '../types';
import { HighlightText } from './HighlightText';

interface ExecutiveCardProps {
  insight: ExecutiveInsight;
  title?: string;
  searchQuery?: string;
}

export const ExecutiveCard: React.FC<ExecutiveCardProps> = ({
  insight,
  title = 'Executive Recommendation',
  searchQuery = '',
}) => {
  return (
    <div className="rounded-xl border border-[#FACC15]/60 dark:border-[#FACC15]/30 bg-[#FEF9C3]/75 dark:bg-[#FACC15]/[0.08] p-4">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-2 h-2 rounded-full bg-[#FACC15]" />
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#854D0E] dark:text-[#FACC15]">
          {title}
        </h4>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-lg p-3 bg-white/90 dark:bg-[#09090B]/70 border border-[#E4E4E7] dark:border-white/[0.08]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8] mb-1">
            <Eye className="w-3.5 h-3.5" />
            Observation
          </div>
          <p className="text-xs leading-relaxed text-[#09090B] dark:text-[#FAFAFA]">
            <HighlightText text={insight.observation} query={searchQuery} />
          </p>
        </div>

        <div className="rounded-lg p-3 bg-white/90 dark:bg-[#09090B]/70 border border-[#E4E4E7] dark:border-white/[0.08]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9D174D] dark:text-[#F472B6] mb-1">
            <Lightbulb className="w-3.5 h-3.5" />
            Root Cause Hypothesis
          </div>
          <p className="text-xs leading-relaxed text-[#09090B] dark:text-[#FAFAFA]">
            <HighlightText text={insight.root_cause_hypothesis} query={searchQuery} />
          </p>
        </div>

        <div className="rounded-lg p-3 bg-white/90 dark:bg-[#09090B]/70 border border-[#E4E4E7] dark:border-white/[0.08]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#854D0E] dark:text-[#FACC15] mb-1">
            <Target className="w-3.5 h-3.5" />
            Recommended Action
          </div>
          <p className="text-xs leading-relaxed text-[#09090B] dark:text-[#FAFAFA]">
            <HighlightText text={insight.recommended_action} query={searchQuery} />
          </p>
        </div>
      </div>
    </div>
  );
};
