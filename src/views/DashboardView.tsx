import { useMemo } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Clock,
  FileSearch,
  MessageSquare,
  NotebookPen,
  RotateCcw,
} from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SmartOwlHero } from '../components/SmartOwl';
import { UserAvatar } from '../components/UserAvatar';
import { CLASS_12_PCM_SYLLABUS } from '../data/cbseSyllabus';
import { useStudy } from '../context/StudyContext';
import {
  calculateCompletionPercent,
  calculateStudyStreak,
  detectChaptersNeedingRevision,
  formatDurationClock,
} from '../utils/studyLogic';

export function DashboardView() {
  const {
    user,
    profile,
    chapters,
    tasks,
    sessions,
    documents,
    mistakes,
    testAttempts,
    updateTask,
    setActiveNav,
    importChaptersBatch,
    notify,
    loginWithGoogle,
    timer,
  } = useStudy();

  const totalStudySec = sessions.reduce((acc, s) => acc + (s.completed ? s.durationSec : 0), 0);
  const totalHours = (totalStudySec / 3600).toFixed(1);
  const completedSessions = sessions.filter((s) => s.completed).length;
  const completedChapters = chapters.filter((c) => c.status === 'completed').length;
  const syllabusPct = calculateCompletionPercent(completedChapters, chapters.length);
  const pendingTasks = tasks.filter((t) => !t.completed);
  const dueRevisions = detectChaptersNeedingRevision(chapters);
  const streak = calculateStudyStreak(sessions);

  const avgAccuracy =
    testAttempts.length > 0
      ? Math.round(
          testAttempts.reduce((acc, t) => acc + (t.maxScore > 0 ? (t.score / t.maxScore) * 100 : 0), 0) /
            testAttempts.length
        )
      : null;

  // Real 7-day hours activity from logged Focus Center sessions
  const weeklyActivity = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const iso = d.toISOString().slice(0, 10);
      const mins = sessions
        .filter((s) => s.completed && s.startedAt.startsWith(iso))
        .reduce((acc, s) => acc + s.durationSec / 60, 0);
      return {
        day: d.toLocaleDateString(undefined, { weekday: 'short' }),
        hours: Number((mins / 60).toFixed(2)),
        minutes: Math.round(mins),
      };
    });
  }, [sessions]);

  const hasAnyWeeklyMinutes = weeklyActivity.some((d) => d.minutes > 0);

  // Subject breakdown from real chapters
  const subjectProgress = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    for (const c of chapters) {
      const entry = map.get(c.subjectName) || { total: 0, done: 0 };
      entry.total += 1;
      if (c.status === 'completed') entry.done += 1;
      map.set(c.subjectName, entry);
    }
    return Array.from(map.entries()).map(([subject, stat]) => ({
      subject,
      ...stat,
      pct: calculateCompletionPercent(stat.done, stat.total),
    }));
  }, [chapters]);

  const handleImportSyllabus = async () => {
    const added = await importChaptersBatch(
      CLASS_12_PCM_SYLLABUS.map((c) => ({
        ...c,
        status: 'not_started',
        confidence: 0,
        lastRevisedAt: '',
        nextReviewAt: '',
        repetitions: 0,
        intervalDays: 0,
      }))
    );
    notify(
      added > 0
        ? `Imported ${added} Class 12 PCM CBSE chapters into your planner.`
        : 'All Class 12 PCM template chapters are already in your syllabus.',
      'success'
    );
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Editorial Greeting Card + Big Hours Spent Stat Card (Reference #1) */}
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 desk-card stagger-1 rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center gap-6 bg-[#F2EEE6] dark:bg-[#1E231F]">
          <div className="shrink-0">
            <SmartOwlHero className="w-28 h-28 sm:w-32 sm:h-32" eager />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[#2E5A44] dark:text-[#7EB396] mb-1">
              Class {profile.studentClass} · {profile.board} · {user ? 'Synced' : 'Local desk'}
            </p>
            <div className="flex items-center gap-2.5">
              <UserAvatar
                name={profile.displayName}
                photoUrl={user?.photoURL}
                className="w-8 h-8"
              />
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#232624] dark:text-[#EFECE6] truncate">
                Hello, {profile.displayName || 'Student'}!
              </h1>
            </div>
            <p className="text-sm text-[#4B524D] dark:text-[#C9C6BE] mt-1.5 leading-relaxed max-w-lg">
              {profile.goals || 'Keep steady daily sessions, review your CBSE chapters, and ask Smart Owl whenever a concept feels stuck.'}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => setActiveNav('tutor')}
                className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Ask AI Teacher
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={() => void loginWithGoogle()}
                  className="btn-secondary px-4 py-2.5 text-xs rounded-xl whitespace-nowrap"
                >
                  Sign in for sync
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 desk-card stagger-2 rounded-2xl p-6 sm:p-7 flex flex-col justify-between bg-[#F2EEE6] dark:bg-[#1E231F]">
          <div>
            <div className="font-display text-5xl sm:text-[54px] font-semibold leading-none text-[#2E5A44] dark:text-[#7EB396] tabular-nums">
              {totalHours}
            </div>
            <div className="text-sm font-semibold text-[#232624] dark:text-[#EFECE6] mt-2">
              Hours spent
            </div>
            <p className="text-xs text-[#6D746F] dark:text-[#989C95] mt-1 tabular-nums">
              {completedSessions} session(s) logged · {streak} day streak
            </p>
          </div>

          {timer.running ? (
            <button
              type="button"
              onClick={() => setActiveNav('focus')}
              className="btn-secondary mt-5 w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs"
            >
              <span className="flex items-center gap-2 truncate">
                <Clock className="w-3.5 h-3.5 text-[#2E5A44] dark:text-[#7EB396]" />
                {timer.subjectName} · {formatDurationClock(timer.mode === 'stopwatch' ? timer.elapsedSec : Math.max(0, timer.targetSec - timer.elapsedSec))}
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveNav('focus')}
              className="btn-secondary mt-5 w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs"
            >
              <span>Start Focus Session</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Readiness + Hours Activity | Today's Tasks & Performance */}
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Readiness summary card (Reference #1 Level score) */}
          <div className="desk-card stagger-3 rounded-2xl p-6">
            <h2 className="font-display text-base font-semibold text-[#232624] dark:text-[#EFECE6]">
              Study Snapshot
            </h2>
            <p className="text-xs text-[#6D746F] dark:text-[#989C95] mt-0.5 mb-4">
              Live totals from your own chapters, papers, and mock exams.
            </p>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#F8F5EF] dark:bg-[#262B27] p-3.5">
                <div className="text-[11px] text-[#6D746F] dark:text-[#989C95]">Syllabus</div>
                <div className="font-display text-xl font-semibold text-[#2E5A44] dark:text-[#7EB396] mt-1 tabular-nums">
                  {chapters.length > 0 ? `${syllabusPct}%` : '—'}
                </div>
                <div className="text-[11px] text-[#6D746F] dark:text-[#989C95] tabular-nums">
                  {chapters.length > 0 ? `${completedChapters}/${chapters.length}` : 'Empty'}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F5EF] dark:bg-[#262B27] p-3.5">
                <div className="text-[11px] text-[#6D746F] dark:text-[#989C95]">Library</div>
                <div className="font-display text-xl font-semibold text-[#2E5A44] dark:text-[#7EB396] mt-1 tabular-nums">
                  {documents.length}
                </div>
                <div className="text-[11px] text-[#6D746F] dark:text-[#989C95] tabular-nums">
                  {documents.filter((d) => d.verified).length} verified
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F5EF] dark:bg-[#262B27] p-3.5">
                <div className="text-[11px] text-[#6D746F] dark:text-[#989C95]">Mock Avg</div>
                <div className="font-display text-xl font-semibold text-[#2E5A44] dark:text-[#7EB396] mt-1 tabular-nums">
                  {avgAccuracy !== null ? `${avgAccuracy}%` : '—'}
                </div>
                <div className="text-[11px] text-[#6D746F] dark:text-[#989C95] tabular-nums">
                  {mistakes.length} mistakes
                </div>
              </div>
            </div>
          </div>

          {/* Hours Activity vertical bar chart (Reference #1) */}
          <div className="desk-card stagger-4 rounded-2xl p-6 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#232624] dark:text-[#EFECE6]">
                  Hours Activity
                </h2>
                <p className="text-xs text-[#6D746F] dark:text-[#989C95]">Last 7 days logged</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('progress')}
                className="btn-secondary px-3 py-1.5 text-xs rounded-lg"
              >
                Analytics
              </button>
            </div>

            {!hasAnyWeeklyMinutes ? (
              <div className="h-44 rounded-xl bg-[#F8F5EF] dark:bg-[#262B27] flex flex-col items-center justify-center text-center px-4">
                <Clock className="w-5 h-5 text-[#6D746F] mb-2" />
                <p className="text-xs font-medium text-[#4B524D] dark:text-[#C9C6BE]">
                  No sessions logged this week yet
                </p>
                <p className="text-[11px] text-[#6D746F] dark:text-[#989C95] mt-0.5">
                  Log a session in Focus Center to chart your daily hours.
                </p>
              </div>
            ) : (
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyActivity} barSize={16}>
                    <XAxis dataKey="day" stroke="#6D746F" fontSize={11} axisLine={false} tickLine={false} />
                    <YAxis stroke="#6D746F" fontSize={11} axisLine={false} tickLine={false} width={28} />
                    <Tooltip
                      contentStyle={{
                        background: '#232624',
                        border: 'none',
                        borderRadius: 10,
                        color: '#F8F5EF',
                        fontSize: 12,
                      }}
                      formatter={(val: unknown) => [`${val} min`, 'Focus']}
                    />
                    <Bar dataKey="minutes" fill="#2E5A44" radius={[6, 6, 4, 4]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Today's Tasks & Subject Performance */}
        <div className="lg:col-span-7 desk-card rounded-2xl p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#232624] dark:text-[#EFECE6]">
                Today’s Study Plan
              </h2>
              <p className="text-xs text-[#6D746F] dark:text-[#989C95] mt-0.5 tabular-nums">
                {pendingTasks.length} pending task(s) · {dueRevisions.length} revision(s) due
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('planner')}
              className="btn-secondary px-3.5 py-2 text-xs rounded-xl whitespace-nowrap"
            >
              Open Planner
            </button>
          </div>

          {pendingTasks.length === 0 && dueRevisions.length === 0 ? (
            <div className="rounded-xl bg-[#F8F5EF] dark:bg-[#262B27] py-10 px-5 text-center">
              <BookOpen className="w-6 h-6 text-[#2E5A44] dark:text-[#7EB396] mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-[#232624] dark:text-[#EFECE6]">
                Your study queue is clear
              </p>
              <p className="text-xs text-[#4B524D] dark:text-[#C9C6BE] mt-1 max-w-sm mx-auto leading-relaxed">
                Import the Class 12 PCM chapter checklist or add your first task to start tracking progress and revisions.
              </p>
              <div className="flex flex-wrap justify-center gap-2.5 mt-5">
                {chapters.length === 0 && (
                  <button
                    type="button"
                    onClick={() => void handleImportSyllabus()}
                    className="btn-primary px-4 py-2.5 text-xs rounded-xl"
                  >
                    Import Class 12 PCM Syllabus
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveNav('planner')}
                  className="btn-secondary px-4 py-2.5 text-xs rounded-xl"
                >
                  Add first task
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {dueRevisions.slice(0, 2).map((ch) => (
                <div
                  key={ch.id}
                  className="rounded-xl bg-[#F7EEDB]/75 dark:bg-[#2C281E] border border-[#E6D6B3] dark:border-[#493E2A] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#FFFEFA] dark:bg-[#3A3324] flex items-center justify-center shrink-0">
                      <RotateCcw className="w-4 h-4 text-[#A9701F] dark:text-[#E2B56C]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{ch.title}</div>
                      <div className="text-xs text-[#6D746F] dark:text-[#C9C6BE]">
                        Revision due · {ch.subjectName} · Confidence {ch.confidence}/5
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('progress')}
                    className="btn-secondary px-3 py-1.5 text-xs rounded-lg shrink-0"
                  >
                    Review
                  </button>
                </div>
              ))}

              {pendingTasks.slice(0, 4).map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl bg-[#F8F5EF] dark:bg-[#262B27] border border-[#E4DED4] dark:border-[#343A35] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#E5EFE8] dark:bg-[#2A3B31] flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{t.title}</div>
                      <div className="text-xs text-[#6D746F] dark:text-[#989C95] tabular-nums">
                        {t.subjectName} · {t.dueDate} · {t.durationMin}m
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Mark ${t.title} complete`}
                    onClick={() => void updateTask(t.id, { completed: true })}
                    className="w-7 h-7 rounded-full border-2 border-[#B9B1A3] dark:border-[#555F57] hover:border-[#2E5A44] hover:bg-[#E5EFE8] flex items-center justify-center shrink-0"
                  >
                    <Check className="w-3.5 h-3.5 text-transparent" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Subject Performance preview (Reference #1) */}
          {subjectProgress.length > 0 && (
            <div className="pt-4 border-t border-[#E4DED4] dark:border-[#313732] space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold">Subject Progress</h3>
                <button
                  type="button"
                  onClick={() => setActiveNav('progress')}
                  className="text-xs font-medium text-[#2E5A44] dark:text-[#7EB396] hover:underline"
                >
                  View all chapters
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {subjectProgress.slice(0, 4).map((sp) => (
                  <div key={sp.subject} className="rounded-xl bg-[#F8F5EF] dark:bg-[#262B27] p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                      <span>{sp.subject}</span>
                      <span className="font-mono tabular-nums text-[#2E5A44] dark:text-[#7EB396]">{sp.pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#E4DED4] dark:bg-[#343A35] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#2E5A44] dark:bg-[#4E8B6B]"
                        style={{ width: `${sp.pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[#6D746F] dark:text-[#989C95] mt-1.5 tabular-nums">
                      {sp.done} of {sp.total} chapters completed
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Clean Feature Shortcuts */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { nav: 'paper_hunter' as const, title: 'Paper Hunter', desc: 'Search & verify official CBSE PDFs', icon: FileSearch },
          { nav: 'studio' as const, title: 'Study Studio', desc: 'Notes, formula sheets & PDF guides', icon: NotebookPen },
          { nav: 'exam_intelligence' as const, title: 'Exam Intelligence', desc: 'Analyze papers & review answers', icon: Award },
          { nav: 'focus' as const, title: 'Focus Center', desc: 'Pomodoro, timer & study streaks', icon: Clock },
        ].map((card) => (
          <button
            key={card.nav}
            type="button"
            onClick={() => setActiveNav(card.nav)}
            className="group desk-card desk-card-interactive text-left p-4.5 rounded-2xl flex items-start justify-between gap-3"
          >
            <div>
              <div className="w-9 h-9 rounded-xl bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#2E5A44] dark:text-[#7EB396] flex items-center justify-center mb-3">
                <card.icon className="w-4 h-4" />
              </div>
              <div className="text-sm font-semibold text-[#232624] dark:text-[#EFECE6]">{card.title}</div>
              <div className="text-xs text-[#6D746F] dark:text-[#989C95] mt-0.5">{card.desc}</div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#8B918C] shrink-0 mt-1 transition-transform duration-150 group-hover:translate-x-1 group-hover:text-[#2E5A44] dark:group-hover:text-[#7EB396]" />
          </button>
        ))}
      </div>
    </div>
  );
}
