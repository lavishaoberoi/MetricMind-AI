import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Lock,
  Moon,
  RotateCcw,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import { fetchEda, resetSampleDataset, uploadDataset } from './api';
import { AISettingsDrawer } from './components/AISettingsDrawer';
import { AnomalyTab } from './components/AnomalyTab';
import { KpiHeader } from './components/KpiHeader';
import { PrivacyPayloadModal } from './components/PrivacyPayloadModal';
import { QueryWorkspace } from './components/QueryWorkspace';
import type { AISettings, EdaResponse } from './types';

export function App() {
  const [isDark, setIsDark] = useState(true);
  const [activeTab, setActiveTab] = useState<'analytics' | 'anomalies'>('analytics');
  const [eda, setEda] = useState<EdaResponse | null>(null);
  const [loadingEda, setLoadingEda] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [payloadModalOpen, setPayloadModalOpen] = useState(false);
  const [lastQueryTs, setLastQueryTs] = useState<number>(0);

  const [aiSettings, setAiSettings] = useState<AISettings>({
    mode: 'cloud',
    provider: 'auto',
    customApiKey: '',
    ollamaUrl: 'http://localhost:11434',
    ollamaModel: 'qwen2.5-coder',
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const loadEda = useCallback(async () => {
    setLoadingEda(true);
    try {
      const data = await fetchEda();
      setEda(data);
    } finally {
      setLoadingEda(false);
    }
  }, []);

  useEffect(() => {
    loadEda();
  }, [loadEda]);

  const handleFile = async (file: File) => {
    setUploadError(null);
    setLoadingEda(true);
    try {
      const next = await uploadDataset(file);
      setEda(next);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setLoadingEda(false);
    }
  };

  const handleResetSample = async () => {
    setUploadError(null);
    setLoadingEda(true);
    try {
      const next = await resetSampleDataset();
      setEda(next);
    } finally {
      setLoadingEda(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Subtle Ambient Gradient */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-500/10 via-transparent to-transparent dark:from-indigo-500/15" />

      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-sm">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white">
                  QueryPulse
                </span>
                <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  Phase 1
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                Enterprise AI Business Intelligence
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Zero-Row Exposure Badge + Inspect Modal Trigger */}
            <button
              type="button"
              onClick={() => setPayloadModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 transition-colors cursor-pointer"
              title="Click to inspect the exact schema-only payload sent to the AI"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Zero-Row Exposure Active</span>
              <span className="md:hidden">Zero-Row</span>
              <span className="ml-1 underline decoration-dotted text-[11px]">
                Inspect AI Payload{lastQueryTs > 0 ? ' •' : ''}
              </span>
            </button>

            {/* AI & Privacy Settings */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4 text-indigo-500" />
              <span className="hidden sm:inline">AI & Privacy Settings</span>
            </button>

            {/* Dark/Light Mode Toggle */}
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label="Toggle theme"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {/* Upload & Tab Bar */}
        <div className="mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Navigation Tabs */}
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-indigo-500" />
              NL-to-SQL Analytics
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('anomalies')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'anomalies'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4 text-amber-500" />
              Anomaly Detection
            </button>
          </div>

          {/* Drag-and-Drop CSV/Excel Uploader */}
          <div className="flex flex-wrap items-center gap-2">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleFile(file);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border border-dashed transition-colors cursor-pointer ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                  : 'border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
              }`}
            >
              <Upload className="w-3.5 h-3.5 text-indigo-500" />
              <span>Drag & drop CSV / Excel or click to upload</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }}
              />
            </label>

            {eda && eda.dataset_name !== 'sample_business_data.csv' && (
              <button
                type="button"
                onClick={handleResetSample}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Sample
              </button>
            )}
          </div>
        </div>

        {uploadError && (
          <div className="mb-4 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-400">
            {uploadError}
          </div>
        )}

        {/* Automated EDA & Executive KPI Header */}
        <KpiHeader eda={eda} loading={loadingEda} />

        {/* Active View */}
        {activeTab === 'analytics' ? (
          <QueryWorkspace
            aiSettings={aiSettings}
            isDark={isDark}
            onQueryExecuted={() => setLastQueryTs(Date.now())}
          />
        ) : (
          <AnomalyTab numericColumns={eda?.numeric_columns || ['revenue']} isDark={isDark} />
        )}
      </main>

      {/* Slide-over AI & Privacy Settings Drawer */}
      <AISettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={aiSettings}
        onChange={setAiSettings}
      />

      {/* Inspect AI Payload Modal */}
      <PrivacyPayloadModal
        open={payloadModalOpen}
        onClose={() => setPayloadModalOpen(false)}
      />
    </div>
  );
}

export default App;
