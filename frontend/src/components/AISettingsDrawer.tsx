import React from 'react';
import { Cloud, Cpu, KeyRound, ShieldCheck, X } from 'lucide-react';
import type { AISettings } from '../types';

interface AISettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: AISettings;
  onChange: (next: AISettings) => void;
}

export const AISettingsDrawer: React.FC<AISettingsDrawerProps> = ({
  open,
  onClose,
  settings,
  onChange,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#09090B]/40 backdrop-blur-xs">
      <div className="w-full max-w-md h-full bg-white dark:bg-[#121215] border-l border-[#E4E4E7] dark:border-white/[0.08] shadow-2xl p-6 overflow-y-auto flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] dark:border-white/[0.08] pb-4">
            <div>
              <h2 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                AI & Privacy Settings
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5">
                Zero-Row Exposure firewall is enforced across all execution modes.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] hover:bg-[#F8F9FA] dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              Execution Mode
            </label>

            <button
              type="button"
              onClick={() => onChange({ ...settings, mode: 'cloud', provider: 'auto' })}
              className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                settings.mode === 'cloud'
                  ? 'border-[#09090B] dark:border-[#38BDF8] bg-[#E0F2FE]/40 dark:bg-[#38BDF8]/10'
                  : 'border-[#E4E4E7] dark:border-white/[0.08] hover:border-[#09090B]/40'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-xs text-[#09090B] dark:text-[#FAFAFA]">
                <Cloud className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                Default Cloud Mode
              </div>
              <p className="mt-1 text-[11px] text-[#71717A] leading-relaxed">
                Uses server <code className="font-mono">.env</code> keys (Gemini or OpenAI) with
                built-in deterministic local fallback if no key is configured.
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                onChange({
                  ...settings,
                  mode: 'byok',
                  provider: settings.provider === 'openai' ? 'openai' : 'gemini',
                })
              }
              className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                settings.mode === 'byok'
                  ? 'border-[#09090B] dark:border-[#FACC15] bg-[#FEF9C3]/50 dark:bg-[#FACC15]/10'
                  : 'border-[#E4E4E7] dark:border-white/[0.08] hover:border-[#09090B]/40'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-xs text-[#09090B] dark:text-[#FAFAFA]">
                <KeyRound className="w-4 h-4 text-[#854D0E] dark:text-[#FACC15]" />
                Enterprise BYOK (Bring Your Own Key)
              </div>
              <p className="mt-1 text-[11px] text-[#71717A] leading-relaxed">
                Passed via volatile session headers (<code className="font-mono">X-Custom-API-Key</code>).
                Never saved to disk or browser storage.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onChange({ ...settings, mode: 'ollama', provider: 'ollama' })}
              className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                settings.mode === 'ollama'
                  ? 'border-[#09090B] dark:border-[#F472B6] bg-[#FCE7F3]/50 dark:bg-[#F472B6]/10'
                  : 'border-[#E4E4E7] dark:border-white/[0.08] hover:border-[#09090B]/40'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-xs text-[#09090B] dark:text-[#FAFAFA]">
                <Cpu className="w-4 h-4 text-[#9D174D] dark:text-[#F472B6]" />
                Air-Gapped Local Mode (Ollama)
              </div>
              <p className="mt-1 text-[11px] text-[#71717A] leading-relaxed">
                100% offline execution via local Ollama (<code className="font-mono">localhost:11434</code>).
              </p>
            </button>
          </div>

          {settings.mode === 'byok' && (
            <div className="space-y-3 p-4 rounded-xl bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.08]">
              <div>
                <label className="block text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Provider
                </label>
                <select
                  value={settings.provider === 'openai' ? 'openai' : 'gemini'}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      provider: e.target.value as 'gemini' | 'openai',
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#121215] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA]"
                >
                  <option value="gemini">Google Gemini / Vertex</option>
                  <option value="openai">OpenAI / Azure OpenAI</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Volatile Session API Key
                </label>
                <input
                  type="password"
                  value={settings.customApiKey}
                  onChange={(e) => onChange({ ...settings, customApiKey: e.target.value })}
                  placeholder="Paste API key (memory-only)..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#121215] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA] font-mono"
                />
              </div>
            </div>
          )}

          {settings.mode === 'ollama' && (
            <div className="space-y-3 p-4 rounded-xl bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.08]">
              <div>
                <label className="block text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Ollama Endpoint
                </label>
                <input
                  type="text"
                  value={settings.ollamaUrl}
                  onChange={(e) => onChange({ ...settings, ollamaUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#121215] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA] font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Local Model
                </label>
                <select
                  value={settings.ollamaModel}
                  onChange={(e) => onChange({ ...settings, ollamaModel: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#121215] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA] font-mono"
                >
                  <option value="qwen2.5-coder">qwen2.5-coder</option>
                  <option value="llama3.3">llama3.3</option>
                </select>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full py-2.5 rounded-xl text-xs font-semibold bg-[#09090B] text-[#FFFFFF] hover:bg-[#09090B]/90 dark:bg-[#FAFAFA] dark:text-[#09090B] dark:hover:bg-[#FAFAFA]/90 transition-colors cursor-pointer"
        >
          Apply & Close
        </button>
      </div>
    </div>
  );
};
