import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Flame,
  Flower2,
  Goal,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  Sun,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { apiRequest, clearStoredToken, getStoredToken, setStoredToken } from './api.js';
import {
  INITIAL_DEMO_GOALS,
  analyseTextLocally,
  buildDemoEntries,
  computeDashboardMetrics,
  computeNextLocalScore,
  filterTimelineByRange,
  formatShortDate,
} from './demoData.js';
import './styles.css';

const DEMO_STORAGE_KEY = 'uptick_demo_state';

const nav = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Journal', icon: BookOpen },
  { label: 'Analytics', icon: BarChart3 },
  { label: 'Goals', icon: Goal },
];

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getCategoryTone(category = '') {
  if (category.includes('Learning')) return { icon: BookOpen, color: 'blue' };
  if (category.includes('Career')) return { icon: Target, color: 'violet' };
  if (category.includes('Physical')) return { icon: Activity, color: 'green' };
  return { icon: Sparkles, color: 'blue' };
}

function loadDemoState() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.entries) && Array.isArray(parsed.goals)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh 30-day sample state.
  }
  const initial = { entries: buildDemoEntries(), goals: INITIAL_DEMO_GOALS };
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function saveDemoState(entries, goals) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ entries, goals }));
}

function App() {
  const [dark, setDark] = useState(false);
  const [user, setUser] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(Boolean(getStoredToken()));
  const [page, setPage] = useState('Overview');
  const [mobile, setMobile] = useState(false);
  const [journal, setJournal] = useState('');
  const [entries, setEntries] = useState([]);
  const [goals, setGoals] = useState([]);
  const [toast, setToast] = useState('');
  const [range, setRange] = useState('1M');
  const [showAll, setShowAll] = useState(false);
  const [submittingEntry, setSubmittingEntry] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  function notify(message) {
    setToast(message);
    setTimeout(() => setToast(''), 3000);
  }

  function resetSessionState() {
    clearStoredToken();
    setDemoMode(false);
    setUser(null);
    setEntries([]);
    setGoals([]);
    setJournal('');
    setPage('Overview');
    setSettingsOpen(false);
    setMobile(false);
  }

  async function loadWorkspace(tokenOverride) {
    try {
      const payload = await apiRequest('/api/workspace', { token: tokenOverride });
      setDemoMode(false);
      setUser(payload.user);
      setEntries(payload.entries || []);
      setGoals(payload.goals || []);
    } catch (err) {
      if (err.status === 401) {
        resetSessionState();
      } else {
        notify(err.message || 'Could not load workspace.');
      }
    } finally {
      setCheckingAuth(false);
    }
  }

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    loadWorkspace(token);
  }, []);

  function enterDemoMode() {
    const demo = loadDemoState();
    setDemoMode(true);
    setUser({
      id: 'demo-user',
      name: 'Demo Explorer',
      email: 'demo@uptick.local',
      workspaceName: 'Demo Workspace',
      isDemo: true,
    });
    setEntries(demo.entries);
    setGoals(demo.goals);
    setRange('1M');
    setPage('Overview');
    setJournal('');
    notify('Demo Mode active — isolated 30-day sample workspace.');
  }

  function resetDemoWorkspace() {
    const freshEntries = buildDemoEntries();
    const freshGoals = INITIAL_DEMO_GOALS;
    saveDemoState(freshEntries, freshGoals);
    setEntries(freshEntries);
    setGoals(freshGoals);
    notify('Demo workspace reset to initial 30-day sample data.');
  }

  function exitDemoMode() {
    setDemoMode(false);
    setUser(null);
    setEntries([]);
    setGoals([]);
    setJournal('');
    setPage('Overview');
    setSettingsOpen(false);
    setMobile(false);
    notify('Exited Demo Mode.');
  }

  async function handleAuthSuccess(authResponse) {
    setDemoMode(false);
    setStoredToken(authResponse.token);
    setUser(authResponse.user);
    setCheckingAuth(true);
    await loadWorkspace(authResponse.token);
  }

  async function handleLogout() {
    if (demoMode) {
      exitDemoMode();
      return;
    }
    const token = getStoredToken();
    try {
      if (token) {
        await apiRequest('/api/auth/logout', { method: 'POST', token });
      }
    } catch {
      // Clear local session even if server is unreachable.
    } finally {
      resetSessionState();
      notify('You have been logged out.');
    }
  }

  async function addEntry() {
    if (!journal.trim() || submittingEntry) return;
    setSubmittingEntry(true);
    try {
      if (demoMode) {
        let analysis;
        try {
          analysis = await apiRequest('/api/journal/analyse', {
            method: 'POST',
            body: { text: journal },
            token: '',
          });
        } catch {
          analysis = analyseTextLocally(journal);
        }
        const nowIso = new Date().toISOString();
        const entry = {
          id: `demo-entry-${Date.now()}`,
          createdAt: nowIso,
          dateLabel: formatShortDate(nowIso),
          text: journal.trim(),
          score: computeNextLocalScore(entries, analysis.activities),
          reflection: analysis.reflection,
          activities: analysis.activities,
          isHistoricalBaseline: false,
        };
        const nextEntries = [...entries, entry];
        setEntries(nextEntries);
        saveDemoState(nextEntries, goals);
        setJournal('');
        notify('Added to your isolated Demo Mode timeline.');
        setPage('Overview');
        return;
      }

      const { entry } = await apiRequest('/api/entries', {
        method: 'POST',
        body: { text: journal },
      });
      setEntries((prev) => [...prev, entry]);
      setJournal('');
      notify('Your day has been added to the growth graph.');
      setPage('Overview');
    } catch (err) {
      if (err.status === 401) {
        resetSessionState();
      }
      notify(err.message || 'Could not save entry.');
    } finally {
      setSubmittingEntry(false);
    }
  }

  async function deleteEntry(entryId) {
    if (demoMode) {
      const nextEntries = entries.filter((e) => e.id !== entryId);
      setEntries(nextEntries);
      saveDemoState(nextEntries, goals);
      notify('Demo entry removed.');
      return;
    }
    try {
      await apiRequest(`/api/entries/${entryId}`, { method: 'DELETE' });
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      notify('Entry removed.');
    } catch (err) {
      notify(err.message || 'Could not delete entry.');
    }
  }

  async function createGoal(title) {
    if (demoMode) {
      const goal = {
        id: `demo-goal-${Date.now()}`,
        title,
        meta: 'Demo personal goal',
        progress: 0,
      };
      const nextGoals = [...goals, goal];
      setGoals(nextGoals);
      saveDemoState(entries, nextGoals);
      notify('Demo goal added.');
      return;
    }
    const { goal } = await apiRequest('/api/goals', {
      method: 'POST',
      body: { title },
    });
    setGoals((prev) => [...prev, goal]);
    notify('Goal added.');
  }

  async function updateGoalProgress(goal) {
    const nextProgress = Math.min(100, goal.progress + 10);
    if (demoMode) {
      const nextGoals = goals.map((g) => (g.id === goal.id ? { ...g, progress: nextProgress } : g));
      setGoals(nextGoals);
      saveDemoState(entries, nextGoals);
      return;
    }
    const { goal: updated } = await apiRequest(`/api/goals/${goal.id}`, {
      method: 'PATCH',
      body: { progress: nextProgress },
    });
    setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
  }

  async function deleteGoal(goalId) {
    if (demoMode) {
      const nextGoals = goals.filter((g) => g.id !== goalId);
      setGoals(nextGoals);
      saveDemoState(entries, nextGoals);
      notify('Demo goal deleted.');
      return;
    }
    await apiRequest(`/api/goals/${goalId}`, { method: 'DELETE' });
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
    notify('Goal deleted.');
  }

  async function renameWorkspace(newName) {
    if (demoMode) {
      setUser((prev) => ({ ...prev, workspaceName: newName }));
      setSettingsOpen(false);
      notify('Demo workspace title updated for this session.');
      return;
    }
    const { user: updated } = await apiRequest('/api/auth/workspace', {
      method: 'PATCH',
      body: { workspaceName: newName },
    });
    setUser(updated);
    setSettingsOpen(false);
    notify('Workspace name updated.');
  }

  const timeline = useMemo(
    () =>
      filterTimelineByRange(entries, range, {
        includeHistoricalBaseline: demoMode,
      }),
    [entries, range, demoMode]
  );

  const metrics = useMemo(() => computeDashboardMetrics(entries, goals), [entries, goals]);

  if (checkingAuth) {
    return (
      <div className={dark ? 'app dark auth-shell' : 'app auth-shell'}>
        <div className="panel auth-card loading-card">
          <div className="brand-mark">
            <TrendingUp size={19} />
          </div>
          <b>Loading your workspace...</b>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className={dark ? 'app dark auth-shell' : 'app auth-shell'}>
        <AuthScreen
          dark={dark}
          setDark={setDark}
          onSuccess={handleAuthSuccess}
          onEnterDemo={enterDemoMode}
          toast={toast}
        />
      </div>
    );
  }

  const initials = getInitials(user.name);

  return (
    <div className={dark ? 'app dark' : 'app'}>
      <aside className={'sidebar ' + (mobile ? 'mobile-open' : '')}>
        <div className="brand">
          <div className="brand-mark">
            <TrendingUp size={19} />
          </div>
          <span>
            uptick<span className="brand-dot">.</span>
          </span>
          <button className="mobile-close" onClick={() => setMobile(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <button
          className="workspace workspace-btn"
          onClick={() => setSettingsOpen(true)}
          title="Workspace settings"
        >
          <div className="avatar">{demoMode ? 'D' : initials[0]}</div>
          <div>
            <b>{user.workspaceName}</b>
            <small>{demoMode ? '30-day sample · Isolated' : 'Personal workspace'}</small>
          </div>
          <ChevronDown size={15} />
        </button>

        <div className="nav-label">WORKSPACE</div>
        <nav>
          {nav.map((n) => (
            <button
              key={n.label}
              className={'nav-item ' + (page === n.label ? 'active' : '')}
              onClick={() => {
                setPage(n.label);
                setMobile(false);
              }}
            >
              <n.icon size={18} />
              <span>{n.label}</span>
              {n.label === 'Journal' && <span className="nav-count">{entries.length}</span>}
            </button>
          ))}
        </nav>

        <div className="nav-label second">YOUR SPACE</div>
        <button
          className={'nav-item ' + (page === 'Growth Garden' ? 'active' : '')}
          onClick={() => {
            setPage('Growth Garden');
            setMobile(false);
          }}
        >
          <Flower2 size={18} />
          <span>Growth garden</span>
          <span className="new-pill">NEW</span>
        </button>
        <button
          className="nav-item"
          onClick={() => notify('Rule-based analysis is active (no Gemini key required).')}
        >
          <Sparkles size={18} />
          <span>AI assistant</span>
        </button>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon">
              <Zap size={16} />
            </div>
            <b>{demoMode ? 'Demo Mode active.' : 'Your growth, your pace.'}</b>
            <p>
              {demoMode
                ? 'Explore 30 days of sample records without affecting real user accounts.'
                : 'Every entry adds another piece to your story.'}
            </p>
            <button onClick={() => setPage('Journal')}>
              Add today&apos;s entry <ArrowUpRight size={14} />
            </button>
          </div>

          <button className="nav-item" onClick={() => setSettingsOpen(true)}>
            <Settings size={18} />
            <span>Workspace settings</span>
          </button>

          <div className="profile">
            <div className="avatar profile-avatar">{initials}</div>
            <div className="profile-meta">
              <b>{user.name}</b>
              <small title={user.email}>{demoMode ? 'Demo session (local)' : user.email}</small>
            </div>
            <button
              className="logout-btn"
              onClick={handleLogout}
              title={demoMode ? 'Exit Demo Mode' : 'Log out'}
              aria-label={demoMode ? 'Exit Demo Mode' : 'Log out'}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobile(true)} aria-label="Open menu">
            <Menu />
          </button>
          <div className="crumb">
            {user.workspaceName} <ChevronRight size={14} /> <b>{page}</b>
            {demoMode && <span className="demo-pill">DEMO MODE</span>}
          </div>
          <div className="top-actions">
            {demoMode && (
              <button
                className="topbar-reset"
                onClick={resetDemoWorkspace}
                title="Reset 30-day sample data"
              >
                <RotateCcw size={13} />
                <span>Reset demo</span>
              </button>
            )}
            <button
              className="icon-btn search-btn"
              onClick={() => notify('Search is coming soon.')}
              aria-label="Search"
            >
              <Search size={18} />
            </button>
            <button
              className="icon-btn"
              onClick={() => setDark(!dark)}
              aria-label="Toggle theme"
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              className="icon-btn notification"
              onClick={() => notify('You are all caught up.')}
              aria-label="Notifications"
            >
              <Bell size={18} />
              <i />
            </button>
            <button
              className="topbar-logout"
              onClick={handleLogout}
              title={demoMode ? 'Exit Demo Mode and sign in' : `Log out (${user.email})`}
            >
              <LogOut size={14} />
              <span>{demoMode ? 'Exit demo' : 'Log out'}</span>
            </button>
            <div className="top-avatar" title={user.name}>
              {initials}
            </div>
          </div>
        </header>

        {demoMode && (
          <div className="demo-banner">
            <div>
              <b>DEMO MODE</b>
              <span>
                Showing 30 realistic daily sample records across DSA, Java, college, React, Node.js,
                MongoDB, GitHub, career prep &amp; badminton. Isolated from real accounts and runs
                without a Gemini API key.
              </span>
            </div>
            <button className="text-btn" onClick={exitDemoMode}>
              Sign in / Create account <ArrowUpRight size={13} />
            </button>
          </div>
        )}

        {page === 'Overview' ? (
          <Dashboard
            user={user}
            demoMode={demoMode}
            timeline={timeline}
            metrics={metrics}
            range={range}
            setRange={setRange}
            journal={journal}
            setJournal={setJournal}
            addEntry={addEntry}
            submittingEntry={submittingEntry}
            goals={goals}
            setPage={setPage}
            showAll={showAll}
            setShowAll={setShowAll}
            entries={entries}
          />
        ) : page === 'Journal' ? (
          <Journal
            demoMode={demoMode}
            entries={entries}
            journal={journal}
            setJournal={setJournal}
            addEntry={addEntry}
            submittingEntry={submittingEntry}
            deleteEntry={deleteEntry}
            setPage={setPage}
          />
        ) : page === 'Analytics' ? (
          <Analytics
            demoMode={demoMode}
            timeline={timeline}
            range={range}
            setRange={setRange}
            metrics={metrics}
            entries={entries}
            setPage={setPage}
          />
        ) : page === 'Goals' ? (
          <Goals
            demoMode={demoMode}
            goals={goals}
            metrics={metrics}
            createGoal={createGoal}
            updateGoalProgress={updateGoalProgress}
            deleteGoal={deleteGoal}
            notify={notify}
          />
        ) : (
          <Garden entries={entries} metrics={metrics} setPage={setPage} />
        )}

        <footer className="footer">
          <span>© 2026 UPTICK</span>
          <span>Your life. Your progress. Your evolution.</span>
          <span>
            <CircleHelp size={13} /> Made for the long game.
          </span>
        </footer>
      </main>

      {settingsOpen && (
        <WorkspaceSettingsModal
          user={user}
          demoMode={demoMode}
          onClose={() => setSettingsOpen(false)}
          onSave={renameWorkspace}
          onResetDemo={resetDemoWorkspace}
          onLogout={handleLogout}
        />
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
          >
            <Check size={17} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AuthScreen({ dark, setDark, onSuccess, onEnterDemo, toast }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const body =
        mode === 'signup'
          ? { name, email, password, workspaceName }
          : { email, password };
      const res = await apiRequest(endpoint, { method: 'POST', body, token: '' });
      await onSuccess(res);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-topbar">
        <div className="brand auth-brand">
          <div className="brand-mark">
            <TrendingUp size={19} />
          </div>
          <span>
            uptick<span className="brand-dot">.</span>
          </span>
        </div>
        <button className="icon-btn" onClick={() => setDark(!dark)} aria-label="Toggle theme">
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      <div className="panel auth-card">
        <div className="eyebrow">
          <span className="eyebrow-dot" /> PRIVATE PERSONAL WORKSPACE
        </div>
        <h1>{mode === 'login' ? 'Welcome back.' : 'Create your clean space.'}</h1>
        <p className="muted auth-sub">
          {mode === 'login'
            ? 'Sign in to access your own progress graph, journal, and goals.'
            : 'Every real account starts with a fresh, uncustomized workspace of your own.'}
        </p>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Log in
          </button>
          <button
            type="button"
            className={mode === 'signup' ? 'active' : ''}
            onClick={() => {
              setMode('signup');
              setError('');
            }}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'signup' && (
            <label>
              <span>Full name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alex Rivera"
                required
              />
            </label>
          )}

          <label>
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>

          <label>
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
              minLength={mode === 'signup' ? 6 : 1}
              required
            />
          </label>

          {mode === 'signup' && (
            <label>
              <span>Workspace name (optional)</span>
              <input
                type="text"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                placeholder="Defaults to YourName's space"
              />
            </label>
          )}

          {error && <div className="auth-error">{error}</div>}

          <button type="submit" className="primary-btn auth-submit" disabled={loading}>
            {loading
              ? 'Please wait...'
              : mode === 'login'
              ? 'Log in to workspace'
              : 'Create account & enter'}
            <ArrowUpRight size={15} />
          </button>
        </form>

        <div className="auth-demo-box">
          <div>
            <b>Want to preview UPTICK first?</b>
            <span>
              Explore a 30-day sample workspace with realistic goals, journal logs &amp; analytics.
              Completely isolated from real accounts, no Gemini key needed.
            </span>
          </div>
          <button type="button" className="secondary-btn demo-launch-btn" onClick={onEnterDemo}>
            <Sparkles size={14} /> Explore Demo Mode
          </button>
        </div>
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
          >
            <Check size={17} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function WorkspaceSettingsModal({ user, demoMode, onClose, onSave, onResetDemo, onLogout }) {
  const [name, setName] = useState(user.workspaceName);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setErr('');
    try {
      await onSave(name.trim());
    } catch (error) {
      setErr(error.message || 'Could not update workspace.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="panel modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <div className="section-kicker">WORKSPACE SETTINGS</div>
            <h2>{demoMode ? 'Demo workspace controls' : 'Personalize your space'}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="auth-form">
          <label>
            <span>Workspace name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
            />
          </label>
          <div className="account-summary">
            <small>{demoMode ? 'Demo session (isolated local storage)' : 'Signed in as'}</small>
            <b>{user.name}</b>
            <span>{demoMode ? 'No changes affect real user accounts' : user.email}</span>
          </div>
          {err && <div className="auth-error">{err}</div>}
          <div className="modal-actions">
            {demoMode ? (
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  onResetDemo();
                  onClose();
                }}
              >
                <RotateCcw size={14} /> Reset demo
              </button>
            ) : (
              <button type="button" className="secondary-btn" onClick={onLogout}>
                <LogOut size={14} /> Log out
              </button>
            )}
            <button type="submit" className="primary-btn" disabled={saving || !name.trim()}>
              {saving ? 'Saving...' : 'Save workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TimelineDot({ cx, cy, payload }) {
  if (typeof cx !== 'number' || typeof cy !== 'number') return null;
  if (payload?.isHistoricalBaseline) {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={2.5}
        fill="var(--panel)"
        stroke="#94a3b8"
        strokeWidth={1.75}
      />
    );
  }
  return <circle cx={cx} cy={cy} r={3} fill="#fff" stroke="#3977ee" strokeWidth={2} />;
}

function Dashboard({
  user,
  demoMode,
  timeline,
  metrics,
  range,
  setRange,
  journal,
  setJournal,
  addEntry,
  submittingEntry,
  goals,
  setPage,
  showAll,
  setShowAll,
  entries,
}) {
  const [selected, setSelected] = useState(null);
  const { points, recordedCount, baselineCount } = timeline;
  const { currentScore: score, delta, personalBest, streakDays, daysTracked, milestones, completedGoals } =
    metrics;
  const activeGoalsCount = goals.filter((g) => g.progress < 100).length;

  const recentActivities = entries
    .slice()
    .reverse()
    .flatMap((e) =>
      (e.activities || []).map((a, idx) => {
        const tone = getCategoryTone(a.category);
        return {
          key: `${e.id}-${idx}`,
          icon: tone.icon,
          title: a.category,
          desc: a.description ? `${a.description} — ${e.text}` : e.text,
          color: tone.color,
          time: e.dateLabel,
        };
      })
    );
  const visibleActivities = showAll ? recentActivities : recentActivities.slice(0, 3);
  const todayLabel = new Date()
    .toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
    .toUpperCase();

  return (
    <div className="content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" /> {todayLabel}
          </div>
          <h1>
            {demoMode ? (
              <>
                Your growth is <span>in motion.</span>
              </>
            ) : (
              <>
                Welcome, <span>{user.name.split(/\s+/)[0]}.</span>
              </>
            )}
          </h1>
          <p className="subheading">
            {entries.length
              ? 'A little progress each day adds up to something remarkable.'
              : 'Your space starts clean. Log your first entry to begin your timeline.'}
          </p>
        </div>
        <button className="primary-btn" onClick={() => setPage('Journal')}>
          <Plus size={17} /> Log your day
        </button>
      </div>

      <section className="hero-grid">
        <div className="graph-card panel">
          <div className="card-head">
            <div>
              <div className="section-kicker">
                YOUR GROWTH JOURNEY <span className="live-dot" />
              </div>
              <h2>Progress over time</h2>
              <p className="muted">
                {baselineCount > 0
                  ? `${recordedCount} recorded days + ${baselineCount} simulated weekly baseline points`
                  : `${recordedCount} recorded ${recordedCount === 1 ? 'entry' : 'entries'} in ${range} window`}
              </p>
            </div>
            <div className="range-switch">
              {['1W', '1M', '6M', '1Y'].map((r) => (
                <button
                  key={r}
                  className={range === r ? 'selected' : ''}
                  onClick={() => {
                    setRange(r);
                    setSelected(null);
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="graph-summary">
            <div>
              <strong>
                {score !== null ? score : '—'}
                {score !== null && <small>/100</small>}
              </strong>
              <span className="score-caption">
                {score !== null ? 'Current growth score' : 'No entries logged yet'}
              </span>
            </div>
            {delta !== null ? (
              <div className={'delta ' + (delta >= 0 ? 'up' : 'down')}>
                {delta >= 0 ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}{' '}
                {Math.abs(delta)} pts <span>vs. previous entry</span>
              </div>
            ) : (
              <div className="delta muted-delta">
                <span>Log {entries.length ? 'another' : 'your first'} day to track delta</span>
              </div>
            )}
          </div>

          <div className="chart-wrap">
            {points.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={points}
                  margin={{ top: 16, right: 8, left: -22, bottom: 0 }}
                  onClick={(e) => {
                    if (e?.activePayload?.[0]) setSelected(e.activePayload[0].payload);
                  }}
                >
                  <defs>
                    <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3977ee" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#3977ee" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--grid)" />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    minTickGap={20}
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    dy={10}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--muted)', fontSize: 10 }}
                  />
                  <Tooltip content={<ChartTip demoMode={demoMode} />} />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#3977ee"
                    strokeWidth={3}
                    fill="url(#growthFill)"
                    activeDot={{ r: 6, stroke: '#fff', strokeWidth: 3, fill: '#3977ee' }}
                    dot={<TimelineDot />}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="chart-empty">
                <Sparkles size={20} />
                <b>Your growth graph is clear and ready.</b>
                <span>Submit a check-in below to plot your first point.</span>
              </div>
            )}
          </div>

          <div className="chart-foot">
            <span className="chart-legends">
              <span>
                <i className="legend-line" /> Recorded entries
              </span>
              {baselineCount > 0 && (
                <span>
                  <i className="legend-baseline" /> Simulated historical baseline
                </span>
              )}
            </span>
            <span className="chart-note">
              {points.length ? 'Click a point to explore your day' : 'Starts empty for every user'}
            </span>
          </div>

          {selected && (
            <div className="selected-day">
              <button onClick={() => setSelected(null)}>
                <X size={14} />
              </button>
              <b>
                {selected.fullDate || selected.date} · {selected.score}/100
                {selected.isHistoricalBaseline ? ' · Simulated baseline' : ''}
              </b>
              <span>{selected.detail}</span>
            </div>
          )}
        </div>

        <div className="side-stack">
          <div className="insight-card panel">
            <div className="insight-top">
              <div className="sparkle-box">
                <Sparkles size={17} />
              </div>
              <span>UPTICK INSIGHT</span>
            </div>
            <h3>
              {entries.length
                ? metrics.categoryBreakdown[0]
                  ? `Strong rhythm in ${metrics.categoryBreakdown[0].category}.`
                  : "You're building momentum."
                : 'Fresh workspace, zero clutter.'}
            </h3>
            <p>
              {entries.length
                ? `Across ${entries.length} recorded ${
                    entries.length === 1 ? 'check-in' : 'check-ins'
                  }, your personal best is ${personalBest}/100 with an average of ${metrics.averageScore}/100.`
                : 'No pre-filled history here. Every insight will come directly from your own entries.'}
            </p>
            <div className="insight-bottom">
              <span>{demoMode ? 'DERIVED FROM 30-DAY DEMO RECORDS' : `PERSONALIZED TO ${user.name.toUpperCase()}`}</span>
              <ArrowUpRight size={16} />
            </div>
          </div>

          <div className="streak-card panel">
            <div className="streak-head">
              <div className="streak-icon">
                <Flame size={18} />
              </div>
              <span>ENGAGEMENT STREAK</span>
            </div>
            <div className="streak-number">
              {streakDays} <small>{streakDays === 1 ? 'day' : 'days'}</small>
            </div>
            <p>
              {entries.length
                ? 'Consecutive days checked in, measured from your recorded log dates.'
                : 'Log your first reflection to start your streak.'}
            </p>
            <div className="streak-days">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <div key={i} className={i < Math.min(streakDays, 7) ? 'done' : ''}>
                  {i < Math.min(streakDays, 7) ? <Check size={12} /> : d}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="stats-row">
        <Stat
          icon={TrendingUp}
          label="Personal best"
          value={personalBest !== null ? personalBest : '—'}
          suffix={personalBest !== null ? 'pts' : ''}
          note="Highest recorded score"
          tone="blue"
        />
        <Stat
          icon={Trophy}
          label="Milestones"
          value={milestones.earnedCount}
          suffix={`of ${milestones.totalCount}`}
          note="Achievements unlocked"
          tone="gold"
        />
        <Stat
          icon={CalendarDays}
          label="Days tracked"
          value={daysTracked}
          suffix={daysTracked === 1 ? 'day' : 'days'}
          note={`${entries.length} recorded ${entries.length === 1 ? 'entry' : 'entries'}`}
          tone="green"
        />
        <Stat
          icon={Target}
          label="Active goals"
          value={activeGoalsCount}
          suffix="active"
          note={`${completedGoals} completed`}
          tone="violet"
        />
      </section>

      <section className="lower-grid">
        <div className="panel journal-card">
          <div className="section-title">
            <div>
              <div className="section-kicker">DAILY CHECK-IN</div>
              <h2>How did today go?</h2>
            </div>
            <span className="ai-badge">
              <Sparkles size={12} /> Keyword rules
            </span>
          </div>
          <p className="muted journal-hint">
            Try mentioning DSA, Java, React, Node.js, MongoDB, GitHub, college, or badminton.
          </p>
          <textarea
            value={journal}
            onChange={(e) => setJournal(e.target.value)}
            placeholder="Today I solved DSA problems in Java, pushed React updates to GitHub, and played badminton..."
            rows="3"
          />
          <div className="journal-bottom">
            <span>
              <Sparkles size={13} />{' '}
              {demoMode ? 'Saved to isolated Demo Mode state.' : 'Saved privately to your account.'}
            </span>
            <button
              className="primary-btn"
              onClick={addEntry}
              disabled={!journal.trim() || submittingEntry}
            >
              {submittingEntry ? 'Saving...' : 'Add entry'} <Send size={14} />
            </button>
          </div>
        </div>

        <div className="panel goals-card">
          <div className="section-title">
            <div>
              <div className="section-kicker">IN YOUR FOCUS</div>
              <h2>Goals in progress</h2>
            </div>
            <button className="text-btn" onClick={() => setPage('Goals')}>
              {goals.length ? 'View all' : 'Add goal'} <ArrowUpRight size={14} />
            </button>
          </div>
          {goals.length ? (
            <div className="goal-list">
              {goals.slice(0, 3).map((g, i) => (
                <div className="goal-item" key={g.id}>
                  <div className="goal-info">
                    <span className={'goal-bullet b' + (i % 3)} />
                    <div>
                      <b>{g.title}</b>
                      <small>{g.meta}</small>
                    </div>
                    <strong>{g.progress}%</strong>
                  </div>
                  <div className="progress-track">
                    <i style={{ width: g.progress + '%' }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="inline-empty">
              <span>No goals set yet. Add goals you actually want to track.</span>
              <button className="text-btn" onClick={() => setPage('Goals')}>
                Create your first goal <Plus size={13} />
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="activity-section">
        <div className="section-title">
          <div>
            <div className="section-kicker">YOUR RECENT STORY</div>
            <h2>Small things, adding up.</h2>
          </div>
          <button className="text-btn" onClick={() => setPage('Journal')}>
            Open journal <ArrowUpRight size={14} />
          </button>
        </div>

        {visibleActivities.length ? (
          <>
            <div className="activity-grid">
              {visibleActivities.map((a) => (
                <div className="activity-item" key={a.key}>
                  <div className={'activity-icon ' + a.color}>
                    <a.icon size={17} />
                  </div>
                  <div>
                    <b>{a.title}</b>
                    <p>{a.desc}</p>
                  </div>
                  <span>{a.time}</span>
                </div>
              ))}
            </div>
            {recentActivities.length > 3 && (
              <button className="load-more" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Show less' : `See all activity (${recentActivities.length})`}{' '}
                <ChevronDown size={14} />
              </button>
            )}
          </>
        ) : (
          <div className="panel empty-inline-banner">
            No activity recorded yet — your categorized check-ins will show up here.
          </div>
        )}
      </section>
    </div>
  );
}

function ChartTip({ active, payload, label, demoMode }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  const sourceLabel = point?.isHistoricalBaseline
    ? 'Simulated historical baseline'
    : demoMode
    ? 'Recorded demo entry'
    : 'Recorded entry';

  return (
    <div className="chart-tooltip">
      <b>{point?.fullDate || label}</b>
      <strong>
        {payload[0].value}
        <small>/100</small>
      </strong>
      <span>{sourceLabel}</span>
    </div>
  );
}

function Stat({ icon: Icon, label, value, suffix, note, tone }) {
  return (
    <div className="stat-card panel">
      <div className={'stat-icon ' + tone}>
        <Icon size={17} />
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value}
        {suffix && <small>{suffix}</small>}
      </div>
      <div className="stat-note">{note}</div>
    </div>
  );
}

function Journal({
  demoMode,
  entries,
  journal,
  setJournal,
  addEntry,
  submittingEntry,
  deleteEntry,
  setPage,
}) {
  return (
    <div className="content inner-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">YOUR PERSONAL LOGBOOK</div>
          <h1>
            The daily <span>journal.</span>
          </h1>
          <p className="subheading">
            A place to notice what you&apos;re doing, learning and becoming.
          </p>
        </div>
      </div>

      <div className="journal-layout">
        <div className="panel journal-compose">
          <div className="section-kicker">NEW ENTRY · TODAY</div>
          <h2>What&apos;s your day been like?</h2>
          <p className="muted">
            Write naturally. UPTICK categorizes your activities using built-in rules (no Gemini API
            key needed).
          </p>
          <textarea
            value={journal}
            onChange={(e) => setJournal(e.target.value)}
            placeholder="Today I worked on React and Node.js, practised DSA in Java, pushed to GitHub, and played badminton..."
            rows="8"
          />
          <div className="compose-footer">
            <span>
              <Sparkles size={14} />{' '}
              {demoMode ? 'Saved to isolated Demo Mode state.' : 'Saved privately to your account.'}
            </span>
            <button
              className="primary-btn"
              onClick={addEntry}
              disabled={!journal.trim() || submittingEntry}
            >
              {submittingEntry ? 'Saving...' : 'Analyse my day'} <Sparkles size={15} />
            </button>
          </div>
        </div>

        <div className="journal-tip panel">
          <div className="sparkle-box">
            <Lightbulb size={18} />
          </div>
          <h3>A little reminder</h3>
          <p>
            There is no perfect way to have a day. Learning, building, resting, connecting and
            trying again can all be part of your growth.
          </p>
        </div>
      </div>

      <div className="section-title history-title">
        <div>
          <div className="section-kicker">YOUR TIMELINE</div>
          <h2>Past reflections</h2>
        </div>
        <span className="muted">{entries.length} entries</span>
      </div>

      {entries.length ? (
        <div className="entry-list">
          {[...entries].reverse().map((e) => (
            <div className="panel entry-card" key={e.id}>
              <div className="entry-date">{e.dateLabel}</div>
              <div className="entry-body">
                <p>{e.text}</p>
                <span>
                  <Sparkles size={13} /> {e.reflection}
                </span>
                <div className="entry-tags">
                  {(e.activities || []).map((a, i) => (
                    <i key={i}>{a.category}</i>
                  ))}
                </div>
              </div>
              <div className="entry-score">
                <b>{e.score}</b>
                <small>growth score</small>
                <button
                  className="delete-link"
                  onClick={() => deleteEntry(e.id)}
                  title="Delete entry"
                  aria-label="Delete entry"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state panel">
          <BookOpen size={25} />
          <b>Your story starts here.</b>
          <span>Your journal entries will appear here after your first check-in.</span>
          <button className="text-btn" onClick={() => setPage('Overview')}>
            Back to overview
          </button>
        </div>
      )}
    </div>
  );
}

function Analytics({ demoMode, timeline, range, setRange, metrics, entries, setPage }) {
  const { points, recordedCount, baselineCount } = timeline;
  const { averageScore, currentScore, personalBest, categoryBreakdown, milestones } = metrics;

  return (
    <div className="content inner-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ZOOM OUT &amp; NOTICE</div>
          <h1>
            Your progress, <span>in perspective.</span>
          </h1>
          <p className="subheading">
            All metrics below are computed directly from your recorded journal entries and goals.
          </p>
        </div>
      </div>

      <div className="analytics-cards four-col">
        <Stat
          icon={Activity}
          label="Average score"
          value={averageScore !== null ? averageScore : '—'}
          suffix={averageScore !== null ? '/100' : ''}
          note="Across recorded entries"
          tone="blue"
        />
        <Stat
          icon={TrendingUp}
          label="Latest score"
          value={currentScore !== null ? currentScore : '—'}
          suffix={currentScore !== null ? '/100' : ''}
          note="Most recent entry"
          tone="green"
        />
        <Stat
          icon={Trophy}
          label="Personal best"
          value={personalBest !== null ? personalBest : '—'}
          suffix={personalBest !== null ? '/100' : ''}
          note="Peak recorded score"
          tone="gold"
        />
        <Stat
          icon={CalendarDays}
          label="Journal entries"
          value={entries.length}
          suffix="entries"
          note="Recorded check-ins"
          tone="violet"
        />
      </div>

      <div className="panel analytics-chart">
        <div className="card-head">
          <div>
            <div className="section-kicker">LONG-TERM VIEW</div>
            <h2>Your continuous growth graph</h2>
            <p className="muted">
              {baselineCount > 0
                ? `${recordedCount} recorded days + ${baselineCount} simulated weekly baseline points (${range})`
                : `${recordedCount} recorded entries in ${range} window`}
            </p>
          </div>
          <div className="range-switch">
            {['1W', '1M', '6M', '1Y'].map((r) => (
              <button
                key={r}
                className={range === r ? 'selected' : ''}
                onClick={() => setRange(r)}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="chart-wrap big-chart">
          {points.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={points} margin={{ top: 15, right: 15, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3977ee" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#3977ee" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--grid)" />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  minTickGap={22}
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                />
                <YAxis
                  domain={[0, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                />
                <Tooltip content={<ChartTip demoMode={demoMode} />} />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#3977ee"
                  strokeWidth={3}
                  fill="url(#analyticsFill)"
                  dot={<TimelineDot />}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="chart-empty">
              <BarChart3 size={22} />
              <b>No analytics data yet.</b>
              <button className="text-btn" onClick={() => setPage('Journal')}>
                Write your first journal entry <ArrowUpRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="analytics-split">
        <div className="panel analytics-subpanel">
          <div className="section-kicker">ACTIVITY DISTRIBUTION</div>
          <h2>Focus by category</h2>
          {categoryBreakdown.length ? (
            <div className="breakdown-list">
              {categoryBreakdown.map((item) => (
                <div className="breakdown-row" key={item.category}>
                  <div className="breakdown-head">
                    <b>{item.category}</b>
                    <span>
                      {item.count} logs · {item.percent}%
                    </span>
                  </div>
                  <div className="progress-track breakdown-track">
                    <i style={{ width: item.percent + '%' }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Log entries to see your activity category breakdown.</p>
          )}
        </div>

        <div className="panel analytics-subpanel">
          <div className="section-kicker">MILESTONES &amp; ACHIEVEMENTS</div>
          <h2>
            {milestones.earnedCount} of {milestones.totalCount} unlocked
          </h2>
          <div className="milestones-grid">
            {milestones.items.map((m) => (
              <div className={'milestone-chip ' + (m.earned ? 'earned' : 'locked')} key={m.id}>
                <div className="milestone-icon">
                  {m.earned ? <Award size={15} /> : <Trophy size={15} />}
                </div>
                <div>
                  <b>{m.title}</b>
                  <small>{m.desc}</small>
                </div>
                <span className="milestone-status">{m.earned ? 'Earned' : 'Locked'}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="panel note-panel">
        <Sparkles size={18} />
        <div>
          <b>{demoMode ? 'Demo Mode isolation.' : 'Private to your account.'}</b>
          <p>
            {demoMode
              ? 'Demo records and 6M/1Y simulated weekly baseline checkpoints are kept strictly separate from real user accounts.'
              : 'No shared starter data is mixed into your analytics. Everything shown here belongs to your signed-in workspace.'}
          </p>
        </div>
      </div>
    </div>
  );
}

function Goals({ demoMode, goals, metrics, createGoal, updateGoalProgress, deleteGoal, notify }) {
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);

  async function add() {
    if (!value.trim() || saving) return;
    setSaving(true);
    try {
      await createGoal(value.trim());
      setValue('');
    } catch (err) {
      notify(err.message || 'Could not add goal.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="content inner-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">A DIRECTION, NOT A DEADLINE</div>
          <h1>
            Make room for <span>what matters.</span>
          </h1>
          <p className="subheading">
            {goals.length
              ? `${goals.length - metrics.completedGoals} active · ${metrics.completedGoals} completed`
              : 'Goals give your effort somewhere meaningful to go.'}
          </p>
        </div>
      </div>

      <div className="panel goal-create">
        <div>
          <h2>Set a new intention</h2>
          <p className="muted">
            {demoMode
              ? 'Changes in Demo Mode stay isolated in this browser and can be reset anytime.'
              : 'Keep it simple. You can shape it as you go.'}
          </p>
        </div>
        <div className="goal-input">
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="e.g. Build MongoDB aggregation dashboard"
          />
          <button className="primary-btn" onClick={add} disabled={!value.trim() || saving}>
            <Plus size={16} /> {saving ? 'Adding...' : 'Add goal'}
          </button>
        </div>
      </div>

      {goals.length ? (
        <div className="goals-full">
          {goals.map((g) => (
            <div className="panel goal-full-card" key={g.id}>
              <div className="goal-full-top">
                <div className="goal-badge">
                  <Target size={18} />
                </div>
                <span className="muted">{g.meta}</span>
                <button
                  className="icon-btn"
                  onClick={() => deleteGoal(g.id)}
                  title="Delete goal"
                  aria-label="Delete goal"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <h3>{g.title}</h3>
              <div className="goal-full-progress">
                <div className="progress-track">
                  <i style={{ width: g.progress + '%' }} />
                </div>
                <b>{g.progress}%</b>
              </div>
              <button
                className="text-btn"
                onClick={() => updateGoalProgress(g)}
                disabled={g.progress >= 100}
              >
                {g.progress >= 100 ? 'Completed ✓' : 'Update progress (+10%)'}{' '}
                <ArrowUpRight size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state panel">
          <Target size={25} />
          <b>No goals yet.</b>
          <span>Create your first personal intention above.</span>
        </div>
      )}
    </div>
  );
}

function Garden({ entries, metrics, setPage }) {
  return (
    <div className="content inner-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">A QUIETER KIND OF PROGRESS</div>
          <h1>
            Your growth <span>garden.</span>
          </h1>
          <p className="subheading">
            A little space to appreciate the things that are taking root.
          </p>
        </div>
      </div>
      <div className="garden-panel panel">
        <div className="garden-sky">
          <div className="sun-orb" />
          <div className="cloud cloud-one" />
          <div className="cloud cloud-two" />
          {entries.length >= 1 && <div className="garden-plant plant-one">🌱</div>}
          {entries.length >= 5 && <div className="garden-plant plant-two">🌿</div>}
          {entries.length >= 14 && <div className="garden-plant plant-three">🌷</div>}
          {entries.length >= 25 && <div className="garden-plant plant-four">🌼</div>}
          <div className="garden-ground" />
        </div>
        <div className="garden-caption">
          <div>
            <div className="section-kicker">
              YOUR GARDEN IS GROWING · {metrics.milestones.earnedCount} MILESTONES UNLOCKED
            </div>
            <h2>
              {entries.length
                ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} taking root.`
                : 'Plant your first seed.'}
            </h2>
            <p className="muted">
              Plants bloom as you reach 1, 5, 14, and 25+ recorded check-ins in your workspace.
            </p>
          </div>
          <button className="primary-btn" onClick={() => setPage('Journal')}>
            Add a new entry <Plus size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
