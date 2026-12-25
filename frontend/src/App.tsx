import { useCallback, useEffect, useState } from 'react';
import { LayoutDashboard } from 'lucide-react';
import { fetchEda, resetSampleDataset, uploadDataset } from './api';
import { AISettingsDrawer } from './components/AISettingsDrawer';
import { AnomalyTab } from './components/AnomalyTab';
import { BusinessGlossaryView } from './components/BusinessGlossaryView';
import { KpiHeader } from './components/KpiHeader';
import { PowerBiModal } from './components/PowerBiModal';
import { PrivacyPayloadInspector } from './components/PrivacyPayloadModal';
import { QueryWorkspace } from './components/QueryWorkspace';
import { SchemaProfilingView } from './components/SchemaProfilingView';
import { Sidebar, type NavSection } from './components/Sidebar';
import type { AISettings, EdaResponse } from './types';

const SECTION_TITLES: Record<NavSection, string> = {
  notebook: 'Analytics Notebook',
  anomalies: 'Anomaly Monitor',
  schema: 'Data Explorer',
  glossary: 'Business Metrics',
  payload: 'AI Payload Inspector',
};

export function App() {
  // Default Crisp Light Mode
  const [isDark, setIsDark] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('notebook');
  const [eda, setEda] = useState<EdaResponse | null>(null);
  const [loadingEda, setLoadingEda] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [powerBiOpen, setPowerBiOpen] = useState(false);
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
    <div className="flex h-screen overflow-hidden bg-[#F8F9FA] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] transition-colors">
      {/* Left Collapsible Sidebar Rail */}
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        eda={eda}
        onUploadFile={handleFile}
        onResetSample={handleResetSample}
        onOpenSettings={() => setSettingsOpen(true)}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        lastQueryTs={lastQueryTs}
      />

      {/* Main Scrollable Workspace */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Minimalist Editorial Top Bar */}
        <header className="sticky top-0 z-10 shrink-0 h-13 px-6 border-b border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA]/90 dark:bg-[#09090B]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#71717A]">MetricMind</span>
            <span className="text-[#71717A]">/</span>
            <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              {SECTION_TITLES[activeSection]}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setPowerBiOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#09090B] dark:hover:border-[#FACC15] font-semibold transition-colors cursor-pointer"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-[#854D0E] dark:text-[#FACC15]" />
              Power BI Sync
            </button>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] text-[#71717A] font-mono">
              Mode: <strong className="text-[#09090B] dark:text-[#FAFAFA] uppercase">{aiSettings.mode}</strong>
            </span>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
          {uploadError && (
            <div className="mb-4 rounded-xl bg-[#FCE7F3] dark:bg-[#F472B6]/15 border border-[#F472B6]/40 px-4 py-2.5 text-xs font-medium text-[#9D174D] dark:text-[#F472B6]">
              {uploadError}
            </div>
          )}

          {/* Minimalist Unified KPI Strip */}
          <KpiHeader eda={eda} loading={loadingEda} />

          {activeSection === 'notebook' && (
            <QueryWorkspace
              aiSettings={aiSettings}
              isDark={isDark}
              onQueryExecuted={() => setLastQueryTs(Date.now())}
            />
          )}

          {activeSection === 'anomalies' && (
            <AnomalyTab
              numericColumns={eda?.numeric_columns || ['revenue']}
              datasetName={eda?.dataset_name}
              isDark={isDark}
            />
          )}

          {activeSection === 'schema' && <SchemaProfilingView eda={eda} />}

          {activeSection === 'glossary' && <BusinessGlossaryView />}

          {activeSection === 'payload' && (
            <PrivacyPayloadInspector refreshTrigger={lastQueryTs} />
          )}
        </main>
      </div>

      {/* Slide-over AI & BYOK Settings Drawer */}
      <AISettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={aiSettings}
        onChange={setAiSettings}
      />

      {/* Power BI Integration & Export Hub Modal */}
      <PowerBiModal open={powerBiOpen} onClose={() => setPowerBiOpen(false)} />
    </div>
  );
}

export default App;
