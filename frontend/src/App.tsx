import { useCallback, useEffect, useState } from 'react';
import { LayoutDashboard } from 'lucide-react';
import {
  activateDataset,
  deleteDataset,
  fetchAuthMe,
  fetchDatasets,
  fetchEda,
  fetchNotebookCells,
  renameDataset,
  setAuthToken,
  startDemoSession,
  uploadDataset,
} from './api';
import { AISettingsDrawer } from './components/AISettingsDrawer';
import { AnomalyTab } from './components/AnomalyTab';
import { AuthModal } from './components/AuthModal';
import { BusinessGlossaryView } from './components/BusinessGlossaryView';
import { DatasetsView } from './components/DatasetsView';
import { KpiHeader } from './components/KpiHeader';
import { LandingPage } from './components/LandingPage';
import { PowerBiModal } from './components/PowerBiModal';
import { PrivacyPayloadInspector } from './components/PrivacyPayloadModal';
import { QueryWorkspace, type NotebookFilter } from './components/QueryWorkspace';
import { SchemaProfilingView } from './components/SchemaProfilingView';
import { Sidebar, type NavSection } from './components/Sidebar';
import type { AISettings, AuthSession, DatasetSummary, EdaResponse, QueryResponse } from './types';

const SECTION_TITLES: Record<NavSection, string> = {
  datasets: 'Datasets & Saved Work',
  notebook: 'Analytics Notebook',
  anomalies: 'Anomaly Monitor',
  schema: 'Data Explorer',
  glossary: 'Business Metrics',
  payload: 'AI Payload Inspector',
};

export function App() {
  const [isDark, setIsDark] = useState(false);
  const [route, setRoute] = useState<'/' | '/app'>(() =>
    window.location.pathname.startsWith('/app') ? '/app' : '/'
  );
  const [authModalTab, setAuthModalTab] = useState<'signin' | 'register' | 'demo'>('signin');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('notebook');
  const [eda, setEda] = useState<EdaResponse | null>(null);
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState<string>('sample_business_data');
  const [cellsByDataset, setCellsByDataset] = useState<Record<string, QueryResponse[]>>({});
  const [loadingEda, setLoadingEda] = useState(true);
  const [notebookFilter, setNotebookFilter] = useState<NotebookFilter>('all');
  const [autoQuery, setAutoQuery] = useState<{ id: number; prompt: string } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [powerBiOpen, setPowerBiOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [lastQueryTs, setLastQueryTs] = useState<number>(0);

  const [aiSettings, setAiSettings] = useState<AISettings>({
    mode: 'cloud',
    provider: 'auto',
    customApiKey: '',
    ollamaUrl: 'http://localhost:11434',
    ollamaModel: 'qwen2.5-coder',
  });

  useEffect(() => {
    const onPop = () => {
      setRoute(window.location.pathname.startsWith('/app') ? '/app' : '/');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigateTo = useCallback((nextRoute: '/' | '/app') => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const refreshDatasets = useCallback(async () => {
    const list = await fetchDatasets();
    setDatasets(list.datasets);
    return list;
  }, []);

  const loadInitial = useCallback(async () => {
    setLoadingEda(true);
    try {
      const [session, edaData, dsList] = await Promise.all([
        fetchAuthMe().catch(() => startDemoSession()),
        fetchEda(),
        fetchDatasets(),
      ]);
      setAuthSession(session);
      setEda(edaData);
      setDatasets(dsList.datasets);
      const id = edaData.dataset_id || dsList.active_dataset_id || 'sample_business_data';
      setActiveDatasetId(id);
      const savedCells = await fetchNotebookCells(id);
      setCellsByDataset({ [id]: savedCells });
    } finally {
      setLoadingEda(false);
    }
  }, []);

  const handleAuthenticated = async (session: AuthSession) => {
    setAuthSession(session);
    setNotebookFilter('all');
    navigateTo('/app');
    await loadInitial();
  };

  const handleLaunchDemo = async () => {
    const demo = await startDemoSession();
    setAuthSession(demo);
    setNotebookFilter('all');
    navigateTo('/app');
    await loadInitial();
  };

  const handleSignOut = async () => {
    setAuthToken(null);
    const demo = await startDemoSession();
    setAuthSession(demo);
    setNotebookFilter('all');
    await loadInitial();
  };

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const handleSelectDataset = async (datasetId: string, openPinned = false) => {
    setUploadError(null);
    setLoadingEda(true);
    try {
      const res = await activateDataset(datasetId);
      setEda(res.eda);
      setActiveDatasetId(res.dataset_id);
      setCellsByDataset((prev) => ({ ...prev, [res.dataset_id]: res.cells }));
      await refreshDatasets();
      setNotebookFilter(openPinned ? 'pinned' : 'all');
      setActiveSection('notebook');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to switch dataset');
    } finally {
      setLoadingEda(false);
    }
  };

  const handleFile = async (file: File) => {
    setUploadError(null);
    setLoadingEda(true);
    try {
      const next = await uploadDataset(file);
      const nextId = next.dataset_id || activeDatasetId;
      setEda(next);
      setActiveDatasetId(nextId);
      setCellsByDataset((prev) => ({ ...prev, [nextId]: [] }));
      await refreshDatasets();
      setActiveSection('notebook');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setLoadingEda(false);
    }
  };

  const handleRenameDataset = async (datasetId: string, name: string) => {
    await renameDataset(datasetId, name);
    await refreshDatasets();
    if (datasetId === activeDatasetId && eda) {
      setEda({ ...eda, dataset_name: name });
    }
  };

  const handleDeleteDataset = async (datasetId: string) => {
    await deleteDataset(datasetId);
    const list = await refreshDatasets();
    if (datasetId === activeDatasetId) {
      await handleSelectDataset(list.active_dataset_id || 'sample_business_data');
    }
  };

  const activeCells = cellsByDataset[activeDatasetId] || [];

  if (route === '/') {
    return (
      <>
        <LandingPage
          onLaunchDemo={handleLaunchDemo}
          onOpenAuth={(tab) => {
            setAuthModalTab(tab);
            setAuthModalOpen(true);
          }}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
        />
        <AuthModal
          open={authModalOpen}
          initialTab={authModalTab}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
      </>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8F9FA] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] transition-colors">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        eda={eda}
        datasets={datasets}
        activeDatasetId={activeDatasetId}
        onSelectDataset={handleSelectDataset}
        onUploadFile={handleFile}
        onOpenSettings={() => setSettingsOpen(true)}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        lastQueryTs={lastQueryTs}
        authSession={authSession}
        onOpenAuth={() => {
          setAuthModalTab('signin');
          setAuthModalOpen(true);
        }}
        onSignOut={handleSignOut}
        onBackToLanding={() => navigateTo('/')}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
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

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
          {uploadError && (
            <div className="mb-4 rounded-xl bg-[#FCE7F3] dark:bg-[#F472B6]/15 border border-[#F472B6]/40 px-4 py-2.5 text-xs font-medium text-[#9D174D] dark:text-[#F472B6] flex items-center justify-between gap-3">
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="text-[11px] underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <KpiHeader eda={eda} loading={loadingEda} />

          {activeSection === 'datasets' && (
            <DatasetsView
              datasets={datasets}
              activeDatasetId={activeDatasetId}
              onActivate={handleSelectDataset}
              onRename={handleRenameDataset}
              onDelete={handleDeleteDataset}
              onUploadFile={handleFile}
            />
          )}

          {activeSection === 'notebook' && (
            <QueryWorkspace
              datasetId={activeDatasetId}
              cells={activeCells}
              onCellsChange={(next) => {
                setCellsByDataset((prev) => ({ ...prev, [activeDatasetId]: next }));
                refreshDatasets();
              }}
              suggestedPrompts={
                eda?.suggested_prompts || ['Show total revenue by region']
              }
              aiSettings={aiSettings}
              isDark={isDark}
              onQueryExecuted={() => setLastQueryTs(Date.now())}
              filter={notebookFilter}
              onFilterChange={setNotebookFilter}
              autoQuery={autoQuery}
            />
          )}

          {activeSection === 'anomalies' && (
            <AnomalyTab
              numericColumns={eda?.numeric_columns || ['revenue']}
              datasetName={eda?.dataset_name}
              isDark={isDark}
            />
          )}

          {activeSection === 'schema' && (
            <SchemaProfilingView
              eda={eda}
              onInvestigateCorrelation={(colA, colB) => {
                setNotebookFilter('all');
                setActiveSection('notebook');
                setAutoQuery({
                  id: Date.now(),
                  prompt: `Compare ${colA.replace(/_/g, ' ')} vs ${colB.replace(/_/g, ' ')} scatter`,
                });
              }}
            />
          )}

          {activeSection === 'glossary' && (
            <BusinessGlossaryView datasetId={activeDatasetId} />
          )}

          {activeSection === 'payload' && (
            <PrivacyPayloadInspector refreshTrigger={lastQueryTs} />
          )}
        </main>
      </div>

      <AISettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={aiSettings}
        onChange={setAiSettings}
      />

      <PowerBiModal open={powerBiOpen} onClose={() => setPowerBiOpen(false)} />

      <AuthModal
        open={authModalOpen}
        initialTab={authModalTab}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}

export default App;
