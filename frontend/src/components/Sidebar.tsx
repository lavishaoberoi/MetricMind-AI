import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  ChevronDown,
  Database,
  FileSpreadsheet,
  FolderKanban,
  Lock,
  LogIn,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  Sun,
  Upload,
  UserCircle2,
} from 'lucide-react';
import type { AuthSession, DatasetSummary, EdaResponse } from '../types';

export type NavSection = 'datasets' | 'notebook' | 'anomalies' | 'schema' | 'glossary' | 'payload';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  eda: EdaResponse | null;
  datasets: DatasetSummary[];
  activeDatasetId: string;
  onSelectDataset: (datasetId: string) => void;
  onUploadFile: (file: File) => void;
  onOpenSettings: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  lastQueryTs: number;
  authSession: AuthSession | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onBackToLanding?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  activeSection,
  onSelectSection,
  eda,
  datasets,
  activeDatasetId,
  onSelectDataset,
  onUploadFile,
  onOpenSettings,
  isDark,
  onToggleTheme,
  lastQueryTs,
  authSession,
  onOpenAuth,
  onSignOut,
  onBackToLanding,
}) => {
  const [datasetOpen, setDatasetOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const navItems: { id: NavSection; label: string; icon: React.ReactNode }[] = [
    {
      id: 'datasets',
      label: 'Datasets & Saved Work',
      icon: <FolderKanban className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'notebook',
      label: 'Analytics Notebook',
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'anomalies',
      label: 'Anomaly Monitor',
      icon: <Activity className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'schema',
      label: 'Data Explorer',
      icon: <Database className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'glossary',
      label: 'Business Metrics',
      icon: <BookOpen className="w-4 h-4 shrink-0" />,
    },
  ];

  return (
    <aside
      className={`shrink-0 flex flex-col justify-between border-r border-[#E4E4E7] dark:border-white/[0.08] bg-white dark:bg-[#121215] transition-all duration-200 ${
        collapsed ? 'w-[68px]' : 'w-[240px]'
      }`}
    >
      {/* Top: Brand + Dataset Switcher + Nav */}
      <div className="p-3 space-y-4">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Bold Geometric MetricMind SVG Logo */}
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="shrink-0"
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
            {!collapsed && (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm tracking-tight text-[#09090B] dark:text-[#FAFAFA] truncate">
                    MetricMind
                  </span>
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                    v1
                  </span>
                </div>
                <p className="text-[10px] text-[#71717A] truncate">
                  {authSession?.workspace?.name || 'Demo Workspace'}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] hover:bg-[#F8F9FA] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Dataset Switcher Dropdown + Upload Trigger */}
        {!collapsed && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setDatasetOpen((o) => !o)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA] dark:bg-[#09090B] hover:border-[#09090B] dark:hover:border-white/30 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#09090B] dark:text-[#FAFAFA] truncate font-mono">
                    {eda?.dataset_name || 'Loading...'}
                  </p>
                  <p className="text-[10px] text-[#71717A] tabular-nums">
                    {eda ? `${eda.row_count.toLocaleString()} rows · ${eda.column_count} cols` : 'DuckDB'}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#71717A] transition-transform ${
                  datasetOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {datasetOpen && (
              <div className="mt-1.5 p-2 rounded-lg border border-[#E4E4E7] dark:border-white/[0.1] bg-white dark:bg-[#121215] shadow-lg space-y-2">
                {/* Saved Datasets Quick Switcher */}
                {datasets.length > 0 && (
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {datasets.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          onSelectDataset(d.id);
                          setDatasetOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-[11px] text-left cursor-pointer transition-colors ${
                          d.id === activeDatasetId
                            ? 'bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] font-semibold'
                            : 'text-[#09090B] dark:text-[#FAFAFA] hover:bg-[#F8F9FA] dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="truncate font-mono">{d.name}</span>
                        <span className="text-[10px] opacity-75 shrink-0 tabular-nums">
                          {d.cell_count}c
                        </span>
                      </button>
                    ))}
                  </div>
                )}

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
                    if (file) {
                      onUploadFile(file);
                      setDatasetOpen(false);
                    }
                  }}
                  className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-md border border-dashed text-center cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-[#0284C7] bg-[#E0F2FE]/60 text-[#0284C7]'
                      : 'border-[#E4E4E7] dark:border-white/[0.12] hover:border-[#09090B] dark:hover:border-white/40 text-[#71717A]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                  <span className="text-[11px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
                    + Upload CSV / Excel
                  </span>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        onUploadFile(file);
                        setDatasetOpen(false);
                      }
                    }}
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* Navigation Links */}
        <nav className="space-y-1">
          {!collapsed && (
            <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
              Workspace
            </p>
          )}
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E0F2FE] text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] font-semibold'
                    : 'text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] hover:bg-[#F8F9FA] dark:hover:bg-white/[0.05]'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                {item.icon}
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Footer: Zero-Row Exposure Card, AI Settings, Theme Toggle */}
      <div className="p-3 border-t border-[#E4E4E7] dark:border-white/[0.08] space-y-2">
        {/* Warm Butter Yellow Zero-Row Exposure Card */}
        <div
          className={`w-full rounded-lg border border-[#FACC15]/60 bg-[#FEF9C3] dark:bg-[#FACC15]/12 dark:border-[#FACC15]/30 text-[#854D0E] dark:text-[#FACC15] ${
            collapsed ? 'p-2 flex justify-center' : 'p-2.5 text-left space-y-2'
          }`}
        >
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && (
              <span className="text-[11px] font-semibold tracking-tight">
                Zero-Row Exposure Active
              </span>
            )}
          </div>
          {!collapsed && (
            <>
              <p className="text-[10px] opacity-85 leading-snug">
                Schema-only firewall. Raw rows never leave your session.
              </p>
              <button
                type="button"
                onClick={() => onSelectSection('payload')}
                className={`w-full py-1 px-2 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                  activeSection === 'payload'
                    ? 'bg-[#854D0E] text-[#FEF9C3] border-[#854D0E] dark:bg-[#FACC15] dark:text-[#09090B] dark:border-[#FACC15]'
                    : 'bg-white/80 dark:bg-[#09090B]/60 border-[#854D0E]/30 dark:border-[#FACC15]/30 hover:bg-white dark:hover:bg-[#09090B]'
                }`}
              >
                Inspect AI Payload{lastQueryTs > 0 ? ' •' : ''}
              </button>
            </>
          )}
          {collapsed && (
            <button
              type="button"
              onClick={() => onSelectSection('payload')}
              title="Zero-Row Exposure Active — Inspect AI Payload"
              className="sr-only"
            >
              Inspect AI Payload
            </button>
          )}
        </div>

        {/* AI & BYOK Settings */}
        <button
          type="button"
          onClick={onOpenSettings}
          title={collapsed ? 'AI & BYOK Settings' : undefined}
          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] hover:bg-[#F8F9FA] dark:hover:bg-white/[0.05] transition-colors cursor-pointer ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          {!collapsed && <span>AI & BYOK Settings</span>}
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? 'Switch to Crisp Light Mode' : 'Switch to Linear Obsidian Dark Mode'}
          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] hover:bg-[#F8F9FA] dark:hover:bg-white/[0.05] transition-colors cursor-pointer ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <span className="flex items-center gap-2.5">
            {isDark ? <Sun className="w-4 h-4 text-[#FACC15]" /> : <Moon className="w-4 h-4" />}
            {!collapsed && <span>{isDark ? 'Light Mode' : 'Obsidian Dark'}</span>}
          </span>
        </button>

        {/* User Profile Pill + Sign In / Sign Out */}
        <div
          className={`rounded-lg border border-[#E4E4E7] dark:border-white/[0.08] bg-[#F8F9FA] dark:bg-[#09090B] ${
            collapsed ? 'p-1.5 flex justify-center' : 'p-2 flex items-center justify-between gap-2'
          }`}
        >
          {!collapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <UserCircle2 className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] truncate">
                  {authSession?.user?.full_name || 'Demo Analyst'}
                </p>
                <p className="text-[10px] text-[#71717A] truncate">
                  {authSession?.is_demo !== false ? 'Demo Mode' : authSession.user.email}
                </p>
              </div>
            </div>
          )}

          {authSession && !authSession.is_demo ? (
            <button
              type="button"
              onClick={onSignOut}
              title="Sign Out to Demo Mode"
              className="p-1.5 rounded-md text-[#71717A] hover:text-[#9D174D] dark:hover:text-[#F472B6] hover:bg-white dark:hover:bg-[#121215] cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              title="Sign In / Create Workspace"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] cursor-pointer shrink-0 ${
                collapsed ? 'px-1.5' : ''
              }`}
            >
              <LogIn className="w-3 h-3" />
              {!collapsed && 'Sign In'}
            </button>
          )}
        </div>

        {!collapsed && onBackToLanding && (
          <button
            type="button"
            onClick={onBackToLanding}
            className="w-full text-center py-1 text-[11px] font-medium text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer"
          >
            ← Back to Landing Page
          </button>
        )}
      </div>
    </aside>
  );
};
