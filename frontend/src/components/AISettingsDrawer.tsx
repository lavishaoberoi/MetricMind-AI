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
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-md h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl p-6 overflow-y-auto flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-500" />
                AI & Privacy Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Strict Zero-Row Exposure firewall applies across all modes.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mode Selection */}
          <div className="space-y-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Execution Mode
            </label>

            {/* 1. Default Cloud Mode */}
            <button
              type="button"
              onClick={() => onChange({ ...settings, mode: 'cloud', provider: 'auto' })}
              className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                settings.mode === 'cloud'
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Cloud className="w-4 h-4 text-indigo-500" />
                Default Cloud Mode
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Uses server <code className="font-mono">.env</code> keys (Gemini or OpenAI) with
                built-in deterministic local fallback if no key is present.
              </p>
            </button>

            {/* 2. Enterprise BYOK */}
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
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <KeyRound className="w-4 h-4 text-amber-500" />
                Enterprise BYOK (Bring Your Own Key)
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Sent via volatile session headers (<code className="font-mono">X-Custom-API-Key</code>).
                Never saved to disk or browser storage.
              </p>
            </button>

            {/* 3. Air-Gapped Local Mode (Ollama) */}
            <button
              type="button"
              onClick={() => onChange({ ...settings, mode: 'ollama', provider: 'ollama' })}
              className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                settings.mode === 'ollama'
                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Cpu className="w-4 h-4 text-emerald-500" />
                Air-Gapped Local Mode (Ollama)
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                100% offline execution via local Ollama (<code className="font-mono">localhost:11434</code>).
              </p>
            </button>
          </div>

          {/* BYOK Configuration */}
          {settings.mode === 'byok' && (
            <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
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
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="gemini">Google Gemini / Vertex</option>
                  <option value="openai">OpenAI / Azure OpenAI</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Volatile Session API Key
                </label>
                <input
                  type="password"
                  value={settings.customApiKey}
                  onChange={(e) => onChange({ ...settings, customApiKey: e.target.value })}
                  placeholder="Paste API key (memory-only, never persisted)..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>
          )}

          {/* Ollama Configuration */}
          {settings.mode === 'ollama' && (
            <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Ollama Endpoint
                </label>
                <input
                  type="text"
                  value={settings.ollamaUrl}
                  onChange={(e) => onChange({ ...settings, ollamaUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Local Model
                </label>
                <select
                  value={settings.ollamaModel}
                  onChange={(e) => onChange({ ...settings, ollamaModel: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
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
          className="mt-6 w-full py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer"
        >
          Apply & Close
        </button>
      </div>
    </div>
  );
};
