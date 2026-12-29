import { Check } from 'lucide-react';
import {
  TEST_DIFFICULTY_OPTIONS,
  type TestDifficulty,
  type TestDifficultyOption,
} from '../utils/testDifficulty';

interface DifficultySelectorProps {
  value: TestDifficulty;
  onChange: (next: TestDifficulty) => void;
  legend?: string;
  name?: string;
  disabled?: boolean;
  compact?: boolean;
}

function getSelectedCardStyle(tone: TestDifficultyOption['tone']): string {
  switch (tone) {
    case 'sage':
      return 'border-[#5a7d52] bg-[#edf4e9] dark:border-[#7ca672] dark:bg-[#253322]';
    case 'forest':
      return 'border-[var(--accent)] bg-[var(--accent-soft)]';
    case 'ochre':
      return 'border-[#b97e27] bg-[#fbf1dd] dark:border-[#d8a657] dark:bg-[#332918]';
    case 'terracotta':
      return 'border-[#9e4733] bg-[#f8e9e4] dark:border-[#d47b67] dark:bg-[#36201b]';
  }
}

function getBarColor(tone: TestDifficultyOption['tone'], active: boolean): string {
  if (!active) {
    return 'bg-[var(--border-control)]/70';
  }
  switch (tone) {
    case 'sage':
      return 'bg-[#5a7d52] dark:bg-[#8ec084]';
    case 'forest':
      return 'bg-[var(--accent)]';
    case 'ochre':
      return 'bg-[#b97e27] dark:bg-[#e1b162]';
    case 'terracotta':
      return 'bg-[#9e4733] dark:bg-[#e08976]';
  }
}

function getCheckColor(tone: TestDifficultyOption['tone']): string {
  switch (tone) {
    case 'sage':
      return 'bg-[#5a7d52] text-white dark:bg-[#7ca672] dark:text-[#152014]';
    case 'forest':
      return 'bg-[var(--accent)] text-white';
    case 'ochre':
      return 'bg-[#b97e27] text-white dark:bg-[#d8a657] dark:text-[#1f170c]';
    case 'terracotta':
      return 'bg-[#9e4733] text-white dark:bg-[#d47b67] dark:text-[#24130f]';
  }
}

export function DifficultySelector({
  value,
  onChange,
  legend = 'Difficulty Level',
  name = 'test-difficulty',
  disabled = false,
  compact = false,
}: DifficultySelectorProps) {
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <legend className="text-xs desk-text-muted">{legend}</legend>
        <span className="text-[10px] font-medium desk-text-muted">
          Class 12 CBSE syllabus
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {TEST_DIFFICULTY_OPTIONS.map((opt) => {
          const selected = value === opt.value;
          return (
            <label
              key={opt.value}
              data-difficulty-card={opt.value}
              data-selected={selected ? 'true' : 'false'}
              className={`relative flex flex-col gap-1.5 rounded-xl border transition-colors min-h-[44px] ${
                compact ? 'p-2.5' : 'p-3'
              } ${
                disabled
                  ? 'opacity-55 cursor-not-allowed'
                  : 'cursor-pointer'
              } ${
                selected
                  ? getSelectedCardStyle(opt.tone)
                  : 'border-[var(--border-control)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={opt.value}
                checked={selected}
                onChange={() => onChange(opt.value)}
                className="sr-only peer"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="inline-flex items-end gap-[2px] h-3 shrink-0"
                    aria-hidden="true"
                  >
                    {[1, 2, 3, 4].map((bar) => (
                      <span
                        key={bar}
                        className={`w-[3px] rounded-sm transition-colors ${
                          bar === 1
                            ? 'h-1.5'
                            : bar === 2
                              ? 'h-2'
                              : bar === 3
                                ? 'h-2.5'
                                : 'h-3'
                        } ${getBarColor(opt.tone, bar <= opt.levelBars)}`}
                      />
                    ))}
                  </span>
                  <span className="text-xs font-semibold desk-text truncate">
                    {opt.label}
                  </span>
                </div>

                <span
                  className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                    selected
                      ? getCheckColor(opt.tone)
                      : 'border border-[var(--border-control)] bg-[var(--surface)]'
                  }`}
                  aria-hidden="true"
                >
                  {selected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
              </div>

              <div className="text-[11px] font-medium desk-text-secondary leading-tight">
                {opt.subtitle}
              </div>

              <p className="text-[11px] desk-text-muted leading-snug">
                {opt.description}
              </p>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
