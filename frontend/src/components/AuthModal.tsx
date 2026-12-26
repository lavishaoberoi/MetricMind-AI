import React, { useState } from 'react';
import { Building2, KeyRound, Lock, Sparkles, UserPlus, X } from 'lucide-react';
import { loginUser, registerWorkspace, startDemoSession } from '../api';
import type { AuthSession } from '../types';

interface AuthModalProps {
  open: boolean;
  initialTab?: 'signin' | 'register' | 'demo';
  onClose: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialTab = 'signin',
  onClose,
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<'signin' | 'register' | 'demo'>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const session = await loginUser(email, password);
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const session = await registerWorkspace({
        email,
        password,
        full_name: fullName,
        workspace_name: workspaceName,
      });
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setLoading(true);
    setError(null);
    try {
      const session = await startDemoSession();
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/50 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#121215] border border-[#E4E4E7] dark:border-white/[0.1] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E0F2FE] dark:bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                MetricMind Workspace Access
              </h3>
              <p className="text-[11px] text-[#71717A]">
                Isolated multi-tenant workspaces with JWT authentication.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-[#E4E4E7] dark:border-white/[0.08] flex items-center gap-2 bg-[#F8F9FA] dark:bg-[#09090B]">
          {[
            { id: 'signin', label: 'Sign In', icon: <KeyRound className="w-3.5 h-3.5" /> },
            { id: 'register', label: 'Create Workspace', icon: <UserPlus className="w-3.5 h-3.5" /> },
            { id: 'demo', label: 'Demo Workspace', icon: <Sparkles className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as 'signin' | 'register' | 'demo');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-[#0284C7] dark:border-[#38BDF8] text-[#0284C7] dark:text-[#38BDF8]'
                  : 'border-transparent text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="rounded-lg bg-[#FCE7F3] dark:bg-[#F472B6]/15 border border-[#F472B6]/40 px-3 py-2 text-xs font-medium text-[#9D174D] dark:text-[#F472B6]">
              {error}
            </div>
          )}

          {tab === 'signin' && (
            <form onSubmit={handleSignIn} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="analyst@company.com"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl text-xs font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Sign In to Workspace'}
              </button>
            </form>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Workspace Name
                </label>
                <input
                  type="text"
                  required
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="Acme Analytics"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jane Doe"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jane@acme.com"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Password (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8F9FA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-white/[0.1] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl text-xs font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Creating Workspace...' : 'Create Isolated Workspace'}
              </button>
            </form>
          )}

          {tab === 'demo' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#FACC15]/60 bg-[#FEF9C3]/75 dark:bg-[#FACC15]/10 p-3.5 text-xs text-[#854D0E] dark:text-[#FACC15] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Lock className="w-3.5 h-3.5" />
                  Instant Demo Workspace
                </div>
                <p className="text-[11px] opacity-90 leading-relaxed">
                  Explore MetricMind immediately with pre-loaded SaaS data, Business Glossary rules,
                  and anomaly detection—no registration required.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDemo}
                disabled={loading}
                className="w-full py-2.5 rounded-xl text-xs font-semibold bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Connecting...' : 'Continue with Demo Workspace'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
