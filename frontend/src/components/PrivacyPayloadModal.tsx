import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { fetchLastPrivacyPayload } from '../api';
import type { PrivacyPayloadLog } from '../types';

interface PrivacyPayloadInspectorProps {
  refreshTrigger?: number;
}

export const PrivacyPayloadInspector: React.FC<PrivacyPayloadInspectorProps> = ({
  refreshTrigger = 0,
}) => {
  const [log, setLog] = useState<PrivacyPayloadLog | null>(null);

  useEffect(() => {
    fetchLastPrivacyPayload().then(setLog).catch(() => setLog(null));
  }, [refreshTrigger]);

  return (
    <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] dark:border-white/[0.08] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#FEF9C3] dark:bg-[#FACC15]/15 text-[#854D0E] dark:text-[#FACC15] flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              AI Payload Inspector — Zero-Row Exposure Firewall
            </h2>
            <p className="text-xs text-[#71717A]">
              Exact metadata payload sent on the last AI request. Raw rows and PII are strictly stripped.
            </p>
          </div>
        </div>

        {log && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Zero-Row Exposure: {log.zero_row_exposure ? 'VERIFIED' : 'UNKNOWN'}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] font-mono">
              {log.mode.toUpperCase()} ({log.provider})
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#FCE7F3] text-[#9D174D] dark:bg-[#F472B6]/15 dark:text-[#F472B6] font-mono tabular-nums">
              PII Redactions: {log.pii_redactions}
            </span>
          </div>
        )}
      </div>

      {log?.payload ? (
        <pre className="rounded-xl bg-[#09090B] text-[#38BDF8] p-4 text-xs font-mono overflow-x-auto border border-[#E4E4E7] dark:border-white/[0.1] leading-relaxed">
          {JSON.stringify(log.payload, null, 2)}
        </pre>
      ) : (
        <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-white/[0.1] p-10 text-center text-xs text-[#71717A]">
          No AI query has been executed yet in this session. Run a question in the Analytics
          Notebook to inspect the exact schema-only payload sent to the AI router.
        </div>
      )}
    </div>
  );
};
