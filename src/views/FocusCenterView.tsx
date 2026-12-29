import { useMemo, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Maximize2, Minimize2, Pause, PictureInPicture2, Play, RotateCcw, Save } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { parseClampedNumber, sanitizeNumericDraft } from '../utils/numericInput';
import { formatDurationClock } from '../utils/studyLogic';
import type { FocusMode } from '../types';

const CUSTOM_MIN_BOUNDS = { min: 5, max: 240, fallback: 45 };

export function FocusCenterView() {
  const { timer, setTimer, sessions, recordSession, profile, notify, theme } = useStudy();
  const [customMinInput, setCustomMinInput] = useState('45');
  const [distractionFree, setDistractionFree] = useState(false);

  const axisColor = theme === 'dark' ? '#989C95' : '#6D746F';
  const barColor = theme === 'dark' ? '#4E8B6B' : '#2E5A44';

  const displayedSec =
    timer.mode === 'stopwatch'
      ? timer.elapsedSec
      : Math.max(0, timer.targetSec - timer.elapsedSec);

  const subjectChart = useMemo(() => {
    const totals = new Map<string, number>();
    for (const s of sessions) {
      if (!s.completed) continue;
      totals.set(s.subjectName, (totals.get(s.subjectName) || 0) + s.durationSec / 60);
    }
    return Array.from(totals.entries()).map(([subject, minutes]) => ({
      subject,
      minutes: Math.round(minutes),
    }));
  }, [sessions]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayMinutes = Math.round(
    sessions
      .filter((s) => s.completed && s.startedAt.startsWith(todayIso))
      .reduce((acc, s) => acc + s.durationSec, 0) / 60
  );

  const applyMode = (mode: FocusMode, minutes: number) => {
    setTimer((prev) => ({
      ...prev,
      running: false,
      mode,
      targetSec: Math.max(60, minutes * 60),
      elapsedSec: 0,
      startedAtIso: null,
    }));
  };

  const toggleRun = () => {
    setTimer((prev) => ({
      ...prev,
      running: !prev.running,
      startedAtIso: prev.startedAtIso || new Date().toISOString(),
    }));
  };

  const handleLogCurrent = async () => {
    if (timer.elapsedSec < 30) {
      notify('Study at least 30 seconds before logging a session.', 'info');
      return;
    }
    await recordSession({
      subjectName: timer.subjectName,
      mode: timer.mode,
      durationSec: timer.elapsedSec,
      completed: true,
      startedAt: timer.startedAtIso || new Date().toISOString(),
    });
    setTimer((prev) => ({ ...prev, running: false, elapsedSec: 0, startedAtIso: null }));
    notify(`Logged ${Math.round(timer.elapsedSec / 60)} min of ${timer.subjectName}.`, 'success');
  };

  const timerPanel = (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        distractionFree
          ? 'fixed inset-0 z-50 rounded-none border-none bg-[#161917] text-[#EFECE6] p-8'
          : 'desk-card rounded-2xl p-8 sm:p-12'
      }`}
    >
      <div className="flex flex-wrap items-center justify-center gap-1.5 mb-8">
        {[
          { key: 'pomodoro', label: 'Pomodoro 25m', mode: 'pomodoro' as FocusMode, min: 25 },
          { key: 'short', label: 'Short Break 5m', mode: 'countdown' as FocusMode, min: 5 },
          { key: 'long', label: 'Long Break 15m', mode: 'countdown' as FocusMode, min: 15 },
          { key: 'stopwatch', label: 'Stopwatch', mode: 'stopwatch' as FocusMode, min: 0 },
          {
            key: 'custom',
            label: `Custom ${parseClampedNumber(customMinInput, CUSTOM_MIN_BOUNDS)}m`,
            mode: 'custom' as FocusMode,
            min: parseClampedNumber(customMinInput, CUSTOM_MIN_BOUNDS),
          },
        ].map((preset) => {
          const active =
            timer.mode === preset.mode &&
            (preset.mode !== 'countdown' || timer.targetSec === preset.min * 60);
          return (
            <button
              key={preset.key}
              type="button"
              onClick={() => applyMode(preset.mode, preset.min || 60)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'btn-primary'
                  : distractionFree
                    ? 'bg-[#282D29] text-[#C9C6BE] hover:text-[#EFECE6]'
                    : 'desk-inset desk-text-secondary hover:text-[var(--ink)]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="font-mono tabular-nums text-6xl sm:text-7xl font-semibold tracking-tight mb-4 desk-text-accent">
        {formatDurationClock(displayedSec)}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 mb-8 text-xs">
        <select
          aria-label="Focus subject"
          value={timer.subjectName}
          onChange={(e) => setTimer((prev) => ({ ...prev, subjectName: e.target.value }))}
          className="desk-input px-3 py-1.5 rounded-xl"
        >
          {Array.from(new Set([...profile.subjects, 'Physics', 'Chemistry', 'Mathematics', 'English Core'])).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        {timer.mode === 'custom' && (
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            enterKeyHint="done"
            autoComplete="off"
            value={customMinInput}
            onChange={(e) => {
              const cleaned = sanitizeNumericDraft(e.target.value);
              setCustomMinInput(cleaned);
              if (cleaned !== '') {
                const parsed = Number.parseInt(cleaned, 10);
                if (Number.isFinite(parsed) && parsed >= CUSTOM_MIN_BOUNDS.min && parsed <= CUSTOM_MIN_BOUNDS.max) {
                  setTimer((prev) => ({ ...prev, targetSec: parsed * 60, elapsedSec: 0, running: false }));
                }
              }
            }}
            onBlur={() => {
              const clamped = parseClampedNumber(customMinInput, CUSTOM_MIN_BOUNDS);
              setCustomMinInput(String(clamped));
              setTimer((prev) => ({ ...prev, targetSec: clamped * 60, elapsedSec: 0, running: false }));
            }}
            aria-label="Custom session minutes"
            className="desk-input w-24 min-h-[40px] px-3 py-1.5 rounded-xl text-base sm:text-sm tabular-nums"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={toggleRun}
          className="btn-primary inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm"
        >
          {timer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {timer.running ? 'Pause' : 'Start Focus'}
        </button>

        <button
          type="button"
          onClick={() => setTimer((prev) => ({ ...prev, running: false, elapsedSec: 0, startedAtIso: null }))}
          aria-label="Reset timer"
          className="btn-secondary p-2.5 rounded-xl"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => void handleLogCurrent()}
          className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs"
        >
          <Save className="w-3.5 h-3.5" /> Log Session
        </button>

        <button
          type="button"
          onClick={() => setTimer((prev) => ({ ...prev, floatingVisible: !prev.floatingVisible }))}
          className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs"
        >
          <PictureInPicture2 className="w-3.5 h-3.5" />
          {timer.floatingVisible ? 'Hide Mini-Timer' : 'Mini-Timer'}
        </button>

        <button
          type="button"
          onClick={() => setDistractionFree((v) => !v)}
          className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs"
        >
          {distractionFree ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          {distractionFree ? 'Exit Focus' : 'Fullscreen'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
            Focus Center
          </h1>
          <p className="text-sm desk-text-secondary mt-1 tabular-nums">
            Today: {todayMinutes} min logged · Keep the floating mini-timer visible while switching tabs.
          </p>
        </div>
      </div>

      {timerPanel}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 desk-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold desk-text mb-4">Subject-Wise Focus Time (Minutes)</h2>
          {subjectChart.length === 0 ? (
            <div className="h-52 desk-inset rounded-xl flex items-center justify-center text-xs desk-text-muted px-4 text-center">
              Complete or log a session to populate your subject chart.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectChart}>
                  <XAxis dataKey="subject" stroke={axisColor} fontSize={12} axisLine={false} tickLine={false} />
                  <YAxis stroke={axisColor} fontSize={12} axisLine={false} tickLine={false} width={32} />
                  <Tooltip
                    contentStyle={{
                      background: '#232624',
                      border: '1px solid #313732',
                      borderRadius: 10,
                      color: '#F8F5EF',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="minutes" fill={barColor} radius={[6, 6, 4, 4]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 desk-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 desk-border-b">
            <h2 className="text-sm font-semibold desk-text">Recent Sessions ({sessions.length})</h2>
          </div>
          {sessions.length === 0 ? (
            <div className="p-6 text-center text-xs desk-text-muted">No focus sessions logged yet.</div>
          ) : (
            <div className="desk-divider max-h-60 overflow-y-auto">
              {sessions.slice(0, 15).map((s) => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium desk-text">{s.subjectName}</div>
                    <div className="desk-text-muted mt-0.5 tabular-nums">
                      {s.mode} · {s.startedAt.slice(0, 10)}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-semibold desk-text-accent">
                    {Math.round(s.durationSec / 60)} min
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
