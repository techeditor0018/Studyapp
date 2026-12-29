import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  GraduationCap,
  PenTool,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { parseClampedNumber, sanitizeNumericDraft } from '../utils/numericInput';
import { calculateCompletionPercent, rescheduleMissedTasks } from '../utils/studyLogic';
import type { TaskPriority, TaskType } from '../types';

function taskIconAndTint(taskType: TaskType) {
  switch (taskType) {
    case 'revision':
      return { icon: RotateCcw, bg: 'bg-[#F7EEDB] dark:bg-[#3A3222]', fg: 'text-[#9F6A1D] dark:text-[#E2B56C]' };
    case 'practice':
      return { icon: PenTool, bg: 'bg-[#EAE4D9] dark:bg-[#2B2F2C]', fg: 'text-[#3F4641] dark:text-[#D4D0C8]' };
    case 'exam':
      return { icon: GraduationCap, bg: 'bg-[#F6E8E8] dark:bg-[#3B2626]', fg: 'text-[#9E3C3C] dark:text-[#E5A3A3]' };
    case 'break':
      return { icon: Coffee, bg: 'bg-[#E5EFE8] dark:bg-[#26382E]', fg: 'text-[#2E5A44] dark:text-[#86BD9E]' };
    default:
      return { icon: BookOpen, bg: 'bg-[#E5EFE8] dark:bg-[#26382E]', fg: 'text-[#2E5A44] dark:text-[#86BD9E]' };
  }
}

export function SmartPlannerView() {
  const {
    profile,
    subjects,
    addSubject,
    deleteSubject,
    tasks,
    addTask,
    updateTask,
    deleteTask,
    chapters,
    notify,
  } = useStudy();

  const today = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date(`${today.slice(0, 7)}-01T00:00:00Z`));
  const [filter, setFilter] = useState<'all' | 'today' | 'pending' | 'completed'>('all');

  // Add task form
  const [title, setTitle] = useState('');
  const [subjectName, setSubjectName] = useState(profile.subjects[0] || 'Physics');
  const [chapterTitle, setChapterTitle] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [durationMinInput, setDurationMinInput] = useState('60');
  const DURATION_BOUNDS = { min: 5, max: 480, fallback: 45 };
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [taskType, setTaskType] = useState<TaskType>('study');

  // Add subject exam date form
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjExam, setNewSubjExam] = useState('');

  const filteredTasks = useMemo(() => {
    const list = tasks.filter((t) => {
      if (filter === 'pending') return !t.completed;
      if (filter === 'completed') return t.completed;
      if (filter === 'today') return t.dueDate === selectedDate;
      return true;
    });
    return [...list].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [tasks, filter, selectedDate]);

  const completedCount = tasks.filter((t) => t.completed).length;
  const pct = calculateCompletionPercent(completedCount, tasks.length);
  const missedCount = tasks.filter((t) => !t.completed && t.dueDate < today).length;

  const taskDatesSet = useMemo(() => new Set(tasks.filter((t) => !t.completed).map((t) => t.dueDate)), [tasks]);

  // Monthly calendar cells (Reference #4)
  const year = calendarMonth.getUTCFullYear();
  const monthIdx = calendarMonth.getUTCMonth();
  const monthLabel = calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const firstDayWeekday = new Date(Date.UTC(year, monthIdx, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const calendarCells: Array<{ iso: string | null; day: number | null }> = [
    ...Array.from({ length: firstDayWeekday }, () => ({ iso: null, day: null })),
    ...Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const iso = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return { iso, day };
    }),
  ];

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const dayTasks = tasks.filter((t) => t.dueDate === iso);
    return {
      iso,
      weekday: d.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }),
      dayNum: d.getUTCDate(),
      count: dayTasks.length,
      done: dayTasks.filter((t) => t.completed).length,
      mins: dayTasks.reduce((a, t) => a + t.durationMin, 0),
    };
  });

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const durationMin = parseClampedNumber(durationMinInput, DURATION_BOUNDS);
    setDurationMinInput(String(durationMin));
    await addTask({
      subjectName,
      chapterTitle: chapterTitle.trim() || 'General',
      title: title.trim(),
      dueDate,
      durationMin,
      priority,
      completed: false,
      taskType,
    });
    setTitle('');
    setChapterTitle('');
    notify('Task added to planner.', 'success');
  };

  const handleAutoReschedule = async () => {
    const adjusted = rescheduleMissedTasks(tasks, today, profile.dailyHours || 4);
    let moved = 0;
    for (const next of adjusted) {
      const orig = tasks.find((t) => t.id === next.id);
      if (orig && orig.dueDate !== next.dueDate) {
        await updateTask(next.id, { dueDate: next.dueDate });
        moved += 1;
      }
    }
    notify(
      moved > 0
        ? `Rescheduled ${moved} missed task(s) within your ${profile.dailyHours || 4}h/day target.`
        : 'No overdue incomplete tasks to reschedule.',
      moved > 0 ? 'success' : 'info'
    );
  };

  const handleAddBreakRecommendation = async () => {
    await addTask({
      subjectName: 'Wellbeing',
      chapterTitle: 'Recovery',
      title: '15-minute screen-free walk & hydration break',
      dueDate: selectedDate,
      durationMin: 15,
      priority: 'low',
      completed: false,
      taskType: 'break',
    });
    notify('Scheduled a 15-min break.', 'success');
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjName.trim()) return;
    await addSubject({
      name: newSubjName.trim(),
      code: '',
      examDate: newSubjExam,
      targetHours: 40,
      color: '#2E5A44',
    });
    setNewSubjName('');
    setNewSubjExam('');
    notify('Subject exam date saved.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#232624] dark:text-[#EFECE6]">
            Study Planner
          </h1>
          <p className="text-sm text-[#6D746F] dark:text-[#989C95] mt-1 tabular-nums">
            {tasks.length > 0 ? `${completedCount}/${tasks.length} completed (${pct}%)` : 'No tasks scheduled yet'} · Daily target: {profile.dailyHours}h
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleAddBreakRecommendation()}
            className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs rounded-xl"
          >
            <Coffee className="w-3.5 h-3.5" />
            Add Break
          </button>
          <button
            type="button"
            onClick={() => void handleAutoReschedule()}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-xl"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reschedule Missed {missedCount > 0 ? `(${missedCount})` : ''}
          </button>
        </div>
      </div>

      {/* Horizontal 7-Day Week Strip (Reference #4) */}
      <div className="desk-card rounded-2xl p-4">
        <div className="grid grid-cols-7 gap-2 text-center">
          {weekDays.map((day) => {
            const active = day.iso === selectedDate;
            return (
              <button
                key={day.iso}
                type="button"
                onClick={() => {
                  setSelectedDate(day.iso);
                  setDueDate(day.iso);
                  setFilter('today');
                }}
                className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border ${
                  active
                    ? 'bg-[#2E5A44] dark:bg-[#4E8B6B] text-white border-transparent shadow-sm'
                    : 'bg-[#F8F5EF] dark:bg-[#262B27] border-transparent text-[#4B524D] dark:text-[#C9C6BE] hover:border-[#CFC7B9]'
                }`}
              >
                <span className={`text-[10px] font-medium ${active ? 'text-white/85' : 'text-[#6D746F]'}`}>
                  {day.weekday}
                </span>
                <span className="font-display text-base font-semibold mt-0.5 tabular-nums">
                  {day.dayNum}
                </span>
                <span className={`text-[10px] mt-0.5 tabular-nums ${active ? 'text-white/90' : 'text-[#6D746F]'}`}>
                  {day.count > 0 ? `${day.done}/${day.count}` : '—'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Monthly Calendar + Add Task + Exam Dates */}
        <div className="lg:col-span-4 space-y-5">
          {/* Compact Monthly Calendar (Reference #4) */}
          <div className="desk-card rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-semibold">{monthLabel}</h2>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => setCalendarMonth(new Date(Date.UTC(year, monthIdx - 1, 1)))}
                  className="btn-secondary p-1 rounded-lg"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => setCalendarMonth(new Date(Date.UTC(year, monthIdx + 1, 1)))}
                  className="btn-secondary p-1 rounded-lg"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-[#6D746F] mb-1">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <div key={i} className="py-1">{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {calendarCells.map((cell, i) => {
                if (!cell.iso) return <div key={`e-${i}`} />;
                const isSelected = cell.iso === selectedDate;
                const isToday = cell.iso === today;
                const hasTasks = taskDatesSet.has(cell.iso);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      setSelectedDate(cell.iso!);
                      setDueDate(cell.iso!);
                      setFilter('today');
                    }}
                    className={`relative h-8 rounded-full text-xs font-medium tabular-nums flex items-center justify-center ${
                      isSelected
                        ? 'bg-[#2E5A44] dark:bg-[#4E8B6B] text-white font-semibold'
                        : isToday
                          ? 'border border-[#2E5A44] text-[#2E5A44] dark:text-[#7EB396]'
                          : 'hover:bg-[#F1ECE3] dark:hover:bg-[#282D29] text-[#232624] dark:text-[#EFECE6]'
                    }`}
                  >
                    {cell.day}
                    {hasTasks && !isSelected && (
                      <span className="w-1 h-1 rounded-full bg-[#C88F3B] absolute bottom-1" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Add Study Task Form */}
          <form onSubmit={(e) => void handleAddTask(e)} className="desk-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold">Add Study Task</h2>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Revise Nernst Equation numericals"
              className="w-full text-sm px-3 py-2 rounded-xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#F8F5EF] dark:bg-[#161917]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className="text-xs px-2.5 py-2 rounded-xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#F8F5EF] dark:bg-[#161917]"
              >
                {['Physics', 'Chemistry', 'Mathematics', 'English Core', 'Computer Science', 'Biology'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                type="text"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder="Chapter (opt.)"
                list="chapter-options"
                className="text-xs px-2.5 py-2 rounded-xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#F8F5EF] dark:bg-[#161917]"
              />
              <datalist id="chapter-options">
                {chapters.map((c) => <option key={c.id} value={c.title} />)}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="text-xs px-2.5 py-2 rounded-xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#F8F5EF] dark:bg-[#161917] tabular-nums"
              />
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="done"
                autoComplete="off"
                value={durationMinInput}
                onChange={(e) => setDurationMinInput(sanitizeNumericDraft(e.target.value))}
                onBlur={() =>
                  setDurationMinInput(String(parseClampedNumber(durationMinInput, DURATION_BOUNDS)))
                }
                aria-label="Duration in minutes"
                placeholder="60"
                className="text-base sm:text-xs min-h-[40px] px-2.5 py-2 rounded-xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#F8F5EF] dark:bg-[#161917] tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="text-xs px-2.5 py-2 rounded-xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#F8F5EF] dark:bg-[#161917]"
              >
                <option value="high">High Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="low">Low Priority</option>
              </select>
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as TaskType)}
                className="text-xs px-2.5 py-2 rounded-xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#F8F5EF] dark:bg-[#161917]"
              >
                <option value="study">Study</option>
                <option value="revision">Revision</option>
                <option value="practice">Practice</option>
                <option value="exam">Mock Exam</option>
                <option value="break">Break</option>
              </select>
            </div>

            <button
              type="submit"
              className="btn-primary w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs rounded-xl"
            >
              <Plus className="w-3.5 h-3.5" /> Add Task
            </button>
          </form>

          {/* Upcoming exam dates */}
          <div className="desk-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396]" />
              Upcoming Exams
            </h2>
            <form onSubmit={(e) => void handleAddSubject(e)} className="flex gap-2">
              <input
                type="text"
                placeholder="Subject"
                value={newSubjName}
                onChange={(e) => setNewSubjName(e.target.value)}
                className="flex-1 min-w-0 text-xs px-2.5 py-2 rounded-xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#F8F5EF] dark:bg-[#161917]"
              />
              <input
                type="date"
                value={newSubjExam}
                onChange={(e) => setNewSubjExam(e.target.value)}
                className="text-xs px-2 py-2 rounded-xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#F8F5EF] dark:bg-[#161917]"
              />
              <button
                type="submit"
                aria-label="Add exam date"
                className="btn-secondary px-2.5 py-2 rounded-xl text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
            {subjects.length === 0 ? (
              <p className="text-xs text-[#6D746F]">Add board exam dates to track countdowns.</p>
            ) : (
              <div className="divide-y divide-[#E4DED4] dark:divide-[#313732]">
                {subjects.map((s) => (
                  <div key={s.id} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-medium">{s.name}</span>
                      <span className="text-[#6D746F] ml-2 tabular-nums">{s.examDate || 'Date TBD'}</span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${s.name}`}
                      onClick={() => void deleteSubject(s.id)}
                      className="text-[#6D746F] hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Segmented Tabs + Reference #3/#4 Task Cards */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5 flex-wrap">
              {(['all', 'today', 'pending', 'completed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-4 py-1.5 text-xs rounded-full capitalize border ${
                    filter === f
                      ? 'bg-[#2E5A44] dark:bg-[#4E8B6B] text-white border-transparent font-semibold shadow-xs'
                      : 'bg-[#FFFEFA] dark:bg-[#1F2320] border-[#E4DED4] dark:border-[#313732] text-[#4B524D] dark:text-[#C9C6BE] hover:bg-[#F1ECE3]'
                  }`}
                >
                  {f === 'today' ? selectedDate : f}
                </button>
              ))}
            </div>
            <span className="text-xs text-[#6D746F] dark:text-[#989C95] tabular-nums">
              {filteredTasks.length} task(s)
            </span>
          </div>

          {filteredTasks.length === 0 ? (
            <div className="desk-card rounded-2xl p-10 text-center text-sm text-[#6D746F] dark:text-[#989C95]">
              No tasks match this view. Add a study task to fill your schedule.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredTasks.map((t) => {
                const overdue = !t.completed && t.dueDate < today;
                const { icon: Icon, bg, fg } = taskIconAndTint(t.taskType);
                return (
                  <div
                    key={t.id}
                    className="desk-card rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className={`w-10 h-10 rounded-xl ${bg} ${fg} flex items-center justify-center shrink-0`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className={`text-sm font-semibold truncate ${t.completed ? 'line-through text-[#8F9691]' : 'text-[#232624] dark:text-[#EFECE6]'}`}>
                          {t.title}
                        </div>
                        <div className="text-xs text-[#6D746F] dark:text-[#989C95] mt-0.5 tabular-nums">
                          {t.subjectName} · {t.chapterTitle} · {t.dueDate}
                          {overdue ? ' (overdue)' : ''} · {t.durationMin}m · {t.priority}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void updateTask(t.id, { completed: !t.completed })}
                        aria-label={t.completed ? `Mark ${t.title} incomplete` : `Mark ${t.title} complete`}
                        className={`w-7 h-7 rounded-full flex items-center justify-center border-2 ${
                          t.completed
                            ? 'bg-[#2E5A44] dark:bg-[#4E8B6B] border-[#2E5A44] dark:border-[#4E8B6B] text-white'
                            : 'border-[#B9B1A3] dark:border-[#555F57] hover:border-[#2E5A44]'
                        }`}
                      >
                        <Check className={`w-3.5 h-3.5 ${t.completed ? 'opacity-100' : 'opacity-0'}`} />
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete task ${t.title}`}
                        onClick={() => void deleteTask(t.id)}
                        className="p-1.5 rounded-lg text-[#6D746F] hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
