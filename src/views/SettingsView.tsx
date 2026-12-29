import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  LogOut,
  Moon,
  Plus,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  clearStoredPersonalAvatar,
  compressAvatarImage,
  setStoredPersonalAvatar,
  usePersonalAvatar,
  UserAvatar,
} from '../components/UserAvatar';
import { useStudy } from '../context/StudyContext';
import { apiFetch } from '../lib/api';
import { parseClampedNumber, sanitizeNumericDraft } from '../utils/numericInput';
import type { AiProviderPublic, StudentClass } from '../types';

export function SettingsView() {
  const {
    user,
    profile,
    updateProfile,
    providers,
    setProviders,
    aiPrefs,
    updateAiPrefs,
    theme,
    toggleTheme,
    logout,
    loginWithGoogle,
    clearAllLearningMemory,
    notify,
  } = useStudy();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [studentClass, setStudentClass] = useState<StudentClass>(profile.studentClass);
  const [goals, setGoals] = useState(profile.goals);
  const [dailyHoursInput, setDailyHoursInput] = useState(String(profile.dailyHours));
  const DAILY_HOURS_BOUNDS = { min: 0.5, max: 16, fallback: 4, allowDecimal: true };
  const [preferences, setPreferences] = useState(profile.preferences);

  // External Provider form
  const [provName, setProvName] = useState('');
  const [provKind, setProvKind] = useState<'openai' | 'anthropic' | 'custom' | 'gemini'>('openai');
  const [provModel, setProvModel] = useState('gpt-4o-mini');
  const [provEndpoint, setProvEndpoint] = useState('');
  const [provApiKey, setProvApiKey] = useState('');
  const [savingProv, setSavingProv] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const storedAvatar = usePersonalAvatar();

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressAvatarImage(file);
      setStoredPersonalAvatar(dataUrl);
      notify('Personal avatar updated across StudyDesk.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update avatar.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const dailyHours = parseClampedNumber(dailyHoursInput, DAILY_HOURS_BOUNDS);
    setDailyHoursInput(String(dailyHours));
    await updateProfile({
      displayName: displayName.trim() || 'Student',
      studentClass,
      goals: goals.trim(),
      dailyHours,
      preferences: preferences.trim(),
    });
    notify('Learning profile saved to Smart Memory.', 'success');
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify('Sign in with Google first to configure server-side providers.', 'error');
      return;
    }
    if (!provName.trim() || !provModel.trim() || !provApiKey.trim()) {
      notify('Provider name, model, and API key are required.', 'error');
      return;
    }
    setSavingProv(true);
    try {
      const res = await apiFetch<{ providers: AiProviderPublic[] }>('/api/providers', {
        method: 'POST',
        body: JSON.stringify({
          name: provName.trim(),
          kind: provKind,
          model: provModel.trim(),
          endpoint: provEndpoint.trim() || undefined,
          apiKey: provApiKey.trim(),
          enabled: true,
        }),
      });
      setProviders(res.providers);
      setProvName('');
      setProvApiKey('');
      setProvEndpoint('');
      notify('Provider added securely on the backend.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save provider.', 'error');
    } finally {
      setSavingProv(false);
    }
  };

  const handleTestProvider = async (id: string) => {
    if (!user) {
      notify('Sign in with Google to test provider connections.', 'error');
      return;
    }
    setTestingId(id);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; providers: AiProviderPublic[] }>(
        `/api/providers/${encodeURIComponent(id)}/test`,
        { method: 'POST' }
      );
      setProviders(res.providers);
      notify(res.message, res.ok ? 'success' : 'error');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Connection test failed.', 'error');
    } finally {
      setTestingId(null);
    }
  };

  const handleDeleteProvider = async (id: string) => {
    try {
      const res = await apiFetch<{ providers: AiProviderPublic[] }>(
        `/api/providers/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      setProviders(res.providers);
      notify('Provider removed.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove provider.', 'error');
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
            Settings & AI Provider Manager
          </h1>
          <p className="text-sm desk-text-secondary mt-1">
            Configure server-side AI providers, Multi-AI task routing, Smart Memory profile, and theme preferences.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs rounded-xl"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>
          {user ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void loginWithGoogle()}
              className="btn-primary px-4 py-2 text-xs rounded-xl"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </div>

      {/* AI Provider Manager */}
      <section className="desk-card rounded-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold flex items-center gap-2 desk-text">
              <ShieldCheck className="w-4 h-4 desk-text-accent" />
              AI Provider Manager
            </h2>
            <p className="text-xs desk-text-muted mt-1 leading-relaxed">
              The default Google Gemini integration runs automatically via the server environment secret. Optional external provider keys (OpenAI, Anthropic, custom endpoints) are encrypted on the backend server and never exposed to the browser or Firestore. Note: API calls may incur provider usage charges according to your account quota.
            </p>
          </div>
        </div>

        <div className="desk-divider">
          {providers.map((p) => (
            <div key={p.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-sm desk-text flex items-center gap-2">
                  {p.name}
                  {p.lastStatus === 'connected' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-normal text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                    </span>
                  ) : p.lastStatus === 'error' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-normal text-red-700 dark:text-red-400">
                      <XCircle className="w-3.5 h-3.5" /> Error
                    </span>
                  ) : (
                    <span className="text-xs font-normal desk-text-muted">Untested</span>
                  )}
                </div>
                <div className="desk-text-muted mt-0.5">
                  {p.kind} · {p.model} · {p.keyPreview}
                  {p.lastError ? ` · ${p.lastError}` : ''}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={testingId === p.id}
                  onClick={() => void handleTestProvider(p.id)}
                  className="btn-secondary px-3 py-1.5 rounded-lg text-xs"
                >
                  {testingId === p.id ? 'Testing…' : 'Test Connection'}
                </button>
                {!p.builtIn && (
                  <button
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => void handleDeleteProvider(p.id)}
                    className="p-1.5 desk-text-muted hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Add External Provider */}
        <form onSubmit={(e) => void handleAddProvider(e)} className="pt-4 desk-border-t space-y-3">
          <h3 className="text-xs font-semibold desk-text-secondary">Add External Compatible Provider (Optional)</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Display name (e.g., My OpenAI)"
              value={provName}
              onChange={(e) => setProvName(e.target.value)}
              className="desk-input text-xs px-3 py-2 rounded-lg"
            />
            <select
              value={provKind}
              onChange={(e) => setProvKind(e.target.value as typeof provKind)}
              className="desk-input text-xs px-3 py-2 rounded-lg"
            >
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="custom">Custom OpenAI-Compatible</option>
              <option value="gemini">Google Gemini (Custom)</option>
            </select>
            <input
              type="text"
              placeholder="Model (e.g., gpt-4o-mini)"
              value={provModel}
              onChange={(e) => setProvModel(e.target.value)}
              className="desk-input text-xs px-3 py-2 rounded-lg"
            />
            <input
              type="password"
              placeholder="API key (stored encrypted server-side)"
              value={provApiKey}
              onChange={(e) => setProvApiKey(e.target.value)}
              className="desk-input text-xs px-3 py-2 rounded-lg sm:col-span-2"
            />
            {provKind === 'custom' && (
              <input
                type="url"
                placeholder="https://api.example.com/v1/chat/completions"
                value={provEndpoint}
                onChange={(e) => setProvEndpoint(e.target.value)}
                className="desk-input text-xs px-3 py-2 rounded-lg"
              />
            )}
            <button
              type="submit"
              disabled={savingProv}
              className="btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs rounded-xl disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {savingProv ? 'Saving…' : 'Add Provider'}
            </button>
          </div>
          <p className="text-[11px] desk-text-muted">
            Note: External keys added here are encrypted in backend server memory and clear on server restart. Configure permanent server keys via environment variables when self-hosting.
          </p>
        </form>
      </section>

      {/* Multi-AI Brain Task Routing */}
      <section className="desk-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold desk-text">Multi-AI Brain Routing</h2>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          {[
            { key: 'tutorModel' as const, label: 'AI Teacher Explanations' },
            { key: 'pdfModel' as const, label: 'PDF & Exam Analysis' },
            { key: 'studioModel' as const, label: 'Study Studio Generation' },
            { key: 'examinerModel' as const, label: 'Board Answer Evaluation' },
          ].map((slot) => (
            <label key={slot.key} className="block">
              <span className="desk-text-muted">{slot.label}</span>
              <select
                value={aiPrefs[slot.key]}
                onChange={(e) => void updateAiPrefs({ [slot.key]: e.target.value })}
                className="desk-input mt-1 w-full px-3 py-2 rounded-lg"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.model})</option>
                ))}
              </select>
            </label>
          ))}
        </div>

        <div className="pt-3 desk-border-t flex flex-wrap items-center gap-6 text-xs desk-text-secondary">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={aiPrefs.fallbackEnabled}
              onChange={(e) => void updateAiPrefs({ fallbackEnabled: e.target.checked })}
              className="desk-checkbox rounded"
            />
            Enable automatic fallback to default Gemini on provider failure
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={aiPrefs.compareMode}
              onChange={(e) => void updateAiPrefs({ compareMode: e.target.checked })}
              className="desk-checkbox rounded"
            />
            Dual-model comparison mode in AI Teacher
          </label>
        </div>
      </section>

      {/* Smart Memory Profile */}
      <section className="desk-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold desk-text">Smart Memory Profile</h2>
          <button
            type="button"
            onClick={() => void clearAllLearningMemory()}
            className="text-xs text-red-600 dark:text-red-400 hover:underline"
          >
            Clear saved memory
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-[#E4DED4] dark:border-[#313732]">
          <UserAvatar
            name={profile.displayName}
            photoUrl={user?.photoURL}
            className="w-14 h-14"
            textClassName="text-lg"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="text-sm font-semibold desk-text">Personal Avatar</div>
            <p className="text-xs desk-text-muted">
              Shown beside your messages in AI Teacher chat, profile menu, and welcome header. Stored locally on this device.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleAvatarSelected(e)}
                className="sr-only"
                aria-label="Upload personal avatar photo"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg"
              >
                <Camera className="w-3.5 h-3.5" />
                {storedAvatar ? 'Change Photo' : 'Upload Photo'}
              </button>
              {storedAvatar && (
                <button
                  type="button"
                  onClick={() => {
                    clearStoredPersonalAvatar();
                    notify('Custom avatar removed.', 'info');
                  }}
                  className="text-xs desk-text-muted hover:text-red-600 dark:hover:text-red-400 px-2 py-1"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3 text-xs">
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="desk-text-muted">Display Name</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="desk-input mt-1 w-full px-3 py-2 rounded-lg"
              />
            </label>
            <label className="block">
              <span className="desk-text-muted">Class</span>
              <select
                value={studentClass}
                onChange={(e) => setStudentClass(e.target.value as StudentClass)}
                className="desk-input mt-1 w-full px-3 py-2 rounded-lg"
              >
                {(['9', '10', '11', '12'] as StudentClass[]).map((c) => <option key={c} value={c}>Class {c}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="desk-text-muted">Daily Study Target (Hours)</span>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={dailyHoursInput}
                onChange={(e) => setDailyHoursInput(sanitizeNumericDraft(e.target.value, true))}
                onBlur={() =>
                  setDailyHoursInput(String(parseClampedNumber(dailyHoursInput, DAILY_HOURS_BOUNDS)))
                }
                placeholder="4"
                className="desk-input mt-1 w-full text-base sm:text-xs min-h-[40px] px-3 py-2 rounded-lg tabular-nums"
              />
            </label>
          </div>
          <label className="block">
            <span className="desk-text-muted">Study Goals</span>
            <input
              type="text"
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
              className="desk-input mt-1 w-full px-3 py-2 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="desk-text-muted">Explanation Preferences</span>
            <textarea
              rows={2}
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              className="desk-input mt-1 w-full px-3 py-2 rounded-lg"
            />
          </label>
          <button
            type="submit"
            className="btn-primary px-4 py-2 text-xs rounded-xl"
          >
            Save Profile
          </button>
        </form>
      </section>

      {/* Android & GitHub guide pointer */}
      <section className="desk-card rounded-2xl p-6 space-y-2 text-xs desk-text-secondary">
        <h2 className="font-display text-base font-semibold desk-text flex items-center gap-2">
          <Smartphone className="w-4 h-4 desk-text-accent" />
          Android APK & GitHub Deployment
        </h2>
        <p>
          This repository ships with <code className="font-mono">capacitor.config.ts</code>, <code className="font-mono">.github/workflows/android-apk.yml</code>, and step-by-step instructions in <code className="font-mono">README.md</code> so you can package an Android APK while keeping the Node.js API server hosted independently.
        </p>
      </section>
    </div>
  );
}
