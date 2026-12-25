import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { fetchLastPrivacyPayload } from '../api';
import type { PrivacyPayloadLog } from '../types';

interface PrivacyPayloadModalProps {
  open: boolean;
  onClose: () => void;
}

export const PrivacyPayloadModal: React.FC<PrivacyPayloadModalProps> = ({ open, onClose }) => {
  const [log, setLog] = useState<PrivacyPayloadLog | null>(null);

  useEffect(() => {
    if (!open) return;
    fetchLastPrivacyPayload().then(setLog).catch(() => setLog(null));
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500">
              <Lock className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Inspect AI Payload — Zero-Row Exposure Firewall
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Exact metadata sent on the last LLM request. Raw rows and PII are strictly stripped.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {log && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Zero-Row Exposure: {log.zero_row_exposure ? 'VERIFIED' : 'UNKNOWN'}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                Mode: <strong className="uppercase">{log.mode}</strong> ({log.provider})
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                PII Redactions: <strong>{log.pii_redactions}</strong>
              </span>
            </div>
          )}

          {log?.payload ? (
            <pre className="rounded-xl bg-slate-950 text-sky-300 p-4 text-xs font-mono overflow-x-auto border border-slate-800">
              {JSON.stringify(log.payload, null, 2)}
            </pre>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
              No AI query has been executed yet in this session. Run a Natural Language query to
              inspect the exact schema-only payload sent to the AI router.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
