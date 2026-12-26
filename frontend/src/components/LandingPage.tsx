import React from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  Database,
  LayoutDashboard,
  Lock,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
  Zap,
} from 'lucide-react';

interface LandingPageProps {
  onLaunchDemo: () => void;
  onOpenAuth: (tab: 'signin' | 'register') => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onLaunchDemo,
  onOpenAuth,
  isDark,
  onToggleTheme,
}) => {
  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] transition-colors">
      {/* Minimalist Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA]/90 dark:bg-[#09090B]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect
                width="28"
                height="28"
                rx="7"
                className="fill-[#09090B] dark:fill-[#FAFAFA]"
              />
              <path
                d="M6.5 19.5V10.5L11 15L15.5 8.5L21.5 19.5"
                stroke="#38BDF8"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="21.5" cy="9.5" r="2.2" fill="#FACC15" />
            </svg>
            <span className="font-bold text-base tracking-tight">MetricMind</span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#71717A]">
            <a href="#pipeline" className="hover:text-[#09090B] dark:hover:text-[#FAFAFA] transition-colors">
              Pipeline
            </a>
            <a href="#features" className="hover:text-[#09090B] dark:hover:text-[#FAFAFA] transition-colors">
              Features
            </a>
            <a href="#architecture" className="hover:text-[#09090B] dark:hover:text-[#FAFAFA] transition-colors">
              Security &amp; Architecture
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#FACC15]" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#E4E4E7] dark:border-white/[0.1] bg-white dark:bg-[#121215] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#09090B] dark:hover:border-white/30 transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onLaunchDemo}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] hover:opacity-90 transition-opacity cursor-pointer"
            >
              Try Live Demo
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-14 text-center">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] text-xs font-semibold mb-6 border border-[#38BDF8]/30">
          <Lock className="w-3.5 h-3.5" />
          Zero-Row Exposure • Local DuckDB + Hybrid AI
        </div>

        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA] max-w-4xl mx-auto leading-[1.08]">
          Ask your business data anything. Keep every row private.
        </h1>

        <p className="mt-5 text-base sm:text-lg text-[#71717A] max-w-2xl mx-auto leading-relaxed">
          Ask questions in plain English to generate instant charts, uncover hidden anomalies, and
          sync verified insights to Power BI—without ever exposing a single spreadsheet row to
          external AI.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onLaunchDemo}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] hover:opacity-90 transition-opacity cursor-pointer shadow-sm"
          >
            Launch Interactive Demo
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenAuth('register')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121215] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#09090B] dark:hover:border-white/40 transition-colors cursor-pointer"
          >
            Create Free Workspace
          </button>
        </div>

        {/* Interactive UI Preview Card: Zero-Row Exposure Pipeline */}
        <div
          id="pipeline"
          className="scroll-mt-24 mt-12 rounded-2xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-6 sm:p-8 text-left shadow-[0_20px_50px_-20px_rgba(9,9,11,0.12)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-5 mb-6 border-b border-[#E4E4E7] dark:border-white/[0.08]">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F472B6]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FACC15]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]" />
              <span className="ml-2 font-mono text-[#71717A]">
                metricmind-zero-row-pipeline.ts
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#FEF9C3] text-[#854D0E] dark:bg-[#FACC15]/15 dark:text-[#FACC15]">
              🔒 0 Raw Rows Transmitted
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {/* Step 1 */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA] dark:bg-[#09090B] p-4 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#9D174D] dark:text-[#F472B6]">
                <Database className="w-3.5 h-3.5" />
                1. Raw CSV Stays Local
              </div>
              <p className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                In-Memory DuckDB Engine
              </p>
              <div className="rounded-lg bg-white dark:bg-[#121215] border border-[#E4E4E7] dark:border-white/[0.06] p-2.5 font-mono text-[10px] text-[#71717A] space-y-1">
                <div>date | region | revenue | email</div>
                <div className="text-[#9D174D] dark:text-[#F472B6]">[LOCAL ONLY — NEVER SENT]</div>
              </div>
            </div>

            {/* Step 2 */}
            <div className="rounded-xl border border-[#FACC15]/60 dark:border-[#FACC15]/30 bg-[#FEF9C3]/60 dark:bg-[#FACC15]/[0.07] p-4 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#854D0E] dark:text-[#FACC15]">
                <ShieldCheck className="w-3.5 h-3.5" />
                2. Sanitized Schema Only
              </div>
              <p className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                Privacy Guard Firewall
              </p>
              <div className="rounded-lg bg-white/90 dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.06] p-2.5 font-mono text-[10px] text-[#09090B] dark:text-[#FAFAFA] space-y-1">
                <div>{`{ col: "revenue", type: "float",`}</div>
                <div>{`  min: 1070, max: 15754 }`}</div>
              </div>
            </div>

            {/* Step 3 */}
            <div className="rounded-xl border border-[#38BDF8]/50 dark:border-[#38BDF8]/30 bg-[#E0F2FE]/50 dark:bg-[#38BDF8]/[0.08] p-4 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                <Sparkles className="w-3.5 h-3.5" />
                3. Verified DuckDB SQL + Chart
              </div>
              <p className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                Interactive Plotly + Insight
              </p>
              <div className="rounded-lg bg-[#09090B] p-2.5 font-mono text-[10px] text-[#38BDF8] space-y-1">
                <div>SELECT region, SUM(revenue)</div>
                <div>FROM business_data GROUP BY 1</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Pillar Feature Bento Grid */}
      <section id="features" className="scroll-mt-24 max-w-6xl mx-auto px-4 sm:px-6 py-14">
        <div className="mb-8 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Built for enterprise trust and analyst speed
          </h2>
          <p className="mt-2 text-sm text-[#71717A]">
            Four integrated pillars engineered for zero-leakage business intelligence.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Pillar 1: Warm Yellow */}
          <div className="rounded-2xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF9C3] dark:bg-[#FACC15]/15 text-[#854D0E] dark:text-[#FACC15] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold">Zero-Row Exposure Firewall & BYOK</h3>
            <p className="text-xs text-[#71717A] leading-relaxed">
              Only column names, data types, and aggregate summary stats ever reach an LLM. Bring
              your own volatile Gemini/OpenAI key or run 100% air-gapped with local Ollama.
            </p>
          </div>

          {/* Pillar 2: Light Sky Blue */}
          <div className="rounded-2xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] dark:bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold">
              Self-Correcting NL-to-SQL & Verified Cache (&lt; 5ms)
            </h3>
            <p className="text-xs text-[#71717A] leading-relaxed">
              3-attempt DuckDB read-only SQL self-correction loop with multi-turn drill-down memory.
              Verify &amp; save trusted metrics once for instant 0ms-LLM repeat execution.
            </p>
          </div>

          {/* Pillar 3: Soft Blush Pink */}
          <div className="rounded-2xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#FCE7F3] dark:bg-[#F472B6]/15 text-[#9D174D] dark:text-[#F472B6] flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold">
              Automated EDA & IsolationForest Anomaly Monitor
            </h3>
            <p className="text-xs text-[#71717A] leading-relaxed">
              Pre-computes KPI sparklines, 8-bin histograms, Pearson correlations, and &gt;2.5σ +
              IsolationForest spikes/drops with one-click Root Cause Investigation cards.
            </p>
          </div>

          {/* Pillar 4: Jet Black & Slate */}
          <div
            id="powerbi"
            className="rounded-2xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-6 space-y-3"
          >
            <div className="w-10 h-10 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] flex items-center justify-center">
              <LayoutDashboard className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold">
              Semantic Business Glossary & Power BI REST/DAX Sync
            </h3>
            <p className="text-xs text-[#71717A] leading-relaxed">
              Define schema-aware KPI rules (Net Revenue, Gross Margin) once and auto-export
              anomaly-tagged CSVs, DAX measures, and Python Power BI Push scripts.
            </p>
          </div>
        </div>
      </section>

      {/* Architecture & Security Comparison Strip */}
      <section id="architecture" className="scroll-mt-24 max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="rounded-2xl border border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3 p-4 rounded-xl bg-[#FCE7F3]/40 dark:bg-[#F472B6]/[0.06] border border-[#F472B6]/30">
            <h3 className="text-sm font-bold text-[#9D174D] dark:text-[#F472B6]">
              Traditional AI Wrappers
            </h3>
            <ul className="space-y-2 text-xs text-[#71717A]">
              <li className="flex items-start gap-2">
                <X className="w-4 h-4 text-[#9D174D] dark:text-[#F472B6] shrink-0" />
                Uploads raw CSV rows &amp; customer PII directly into third-party LLM context windows.
              </li>
              <li className="flex items-start gap-2">
                <X className="w-4 h-4 text-[#9D174D] dark:text-[#F472B6] shrink-0" />
                Prone to hallucinated math and slow multi-second LLM roundtrips on every refresh.
              </li>
              <li className="flex items-start gap-2">
                <X className="w-4 h-4 text-[#9D174D] dark:text-[#F472B6] shrink-0" />
                No semantic governance or Power BI / DAX integration.
              </li>
            </ul>
          </div>

          <div className="space-y-3 p-4 rounded-xl bg-[#E0F2FE]/50 dark:bg-[#38BDF8]/[0.07] border border-[#38BDF8]/40">
            <h3 className="text-sm font-bold text-[#0284C7] dark:text-[#38BDF8]">
              MetricMind Architecture
            </h3>
            <ul className="space-y-2 text-xs text-[#09090B] dark:text-[#FAFAFA]">
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                Strict Zero-Row Exposure firewall—inspectable on every request.
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                Exact DuckDB SQL execution + Verified Query Cache (&lt; 5ms latency).
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                Multi-tenant SQLAlchemy workspaces, Business Glossary, and Power BI REST/DAX sync.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E4E4E7] dark:border-white/[0.08] py-8 mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#71717A]">
          <div className="flex items-center gap-2 font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            <BookOpen className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
            MetricMind — Enterprise AI Business Intelligence
          </div>
          <div className="flex items-center gap-5">
            <a
              href="https://github.com/lavishaoberoi/MetricMind-AI"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
            >
              GitHub Repository
            </a>
            <button
              type="button"
              onClick={onLaunchDemo}
              className="font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              Launch Workspace →
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
