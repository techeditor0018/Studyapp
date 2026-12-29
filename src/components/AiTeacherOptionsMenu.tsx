import { createPortal } from 'react-dom';
import { Check, RotateCcw, X } from 'lucide-react';
import {
  QUESTION_TYPE_OPTIONS,
  SUBJECT_MENU_OPTIONS,
  type QuestionTypeSelection,
  type SubjectSelection,
} from '../utils/subjectDetector';

interface AiTeacherOptionsMenuProps {
  open: boolean;
  onClose: () => void;
  selectedSubject: SubjectSelection;
  onSelectSubject: (value: SubjectSelection) => void;
  selectedQuestionType: QuestionTypeSelection;
  onSelectQuestionType: (value: QuestionTypeSelection) => void;
  onResetAuto: () => void;
}

export function AiTeacherOptionsMenu({
  open,
  onClose,
  selectedSubject,
  onSelectSubject,
  selectedQuestionType,
  onSelectQuestionType,
  onResetAuto,
}: AiTeacherOptionsMenuProps) {
  if (!open) return null;

  const hasManual = selectedSubject !== 'auto' || selectedQuestionType !== 'auto';

  const content = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-sm font-semibold text-[#232624] dark:text-[#EFECE6]">
          Chat Options
        </span>
        <div className="flex items-center gap-1.5">
          {hasManual && (
            <button
              type="button"
              onClick={onResetAuto}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#2E5A44] dark:text-[#7EB396] hover:bg-[#E5EFE8] dark:hover:bg-[#2A3B31]"
            >
              <RotateCcw className="w-3 h-3" />
              Reset to Auto
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close options menu"
            className="p-1 rounded-lg text-[#6D746F] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Category A: Subject */}
      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6D746F] dark:text-[#989C95]">
          Subject
        </div>
        <div
          role="radiogroup"
          aria-label="Subject selection"
          className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto pr-0.5"
        >
          {SUBJECT_MENU_OPTIONS.map((opt) => {
            const active = selectedSubject === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelectSubject(opt.value)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs border ${
                  active
                    ? 'bg-[#2E5A44] dark:bg-[#4E8B6B] border-transparent text-white font-semibold'
                    : 'bg-[#F8F5EF] dark:bg-[#262B27] border-[#E4DED4] dark:border-[#313732] text-[#232624] dark:text-[#EFECE6] hover:border-[#2E5A44]/50'
                }`}
              >
                {active && <Check className="w-3 h-3 shrink-0" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Category B: Question Type */}
      <div className="space-y-2 pt-3 border-t border-[#E4DED4] dark:border-[#313732]">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6D746F] dark:text-[#989C95]">
          Question Type
        </div>
        <div
          role="radiogroup"
          aria-label="Question type selection"
          className="grid grid-cols-2 gap-1.5"
        >
          {QUESTION_TYPE_OPTIONS.map((opt) => {
            const active = selectedQuestionType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelectQuestionType(opt.value)}
                className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs border text-center leading-tight ${
                  active
                    ? 'bg-[#2E5A44] dark:bg-[#4E8B6B] border-transparent text-white font-semibold'
                    : 'bg-[#F8F5EF] dark:bg-[#262B27] border-[#E4DED4] dark:border-[#313732] text-[#232624] dark:text-[#EFECE6] hover:border-[#2E5A44]/50'
                }`}
              >
                {active && <Check className="w-3 h-3 shrink-0" />}
                <span>{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop: compact popover anchored above composer button */}
      <div
        className="hidden sm:block fixed inset-0 z-40"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label="Subject and question type options"
        className="hidden sm:block toast-enter absolute bottom-full left-0 mb-2 z-50 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl desk-card p-4 shadow-xl"
      >
        {content}
      </div>

      {/* Mobile: portaled bottom sheet above floating dock & view-enter stacking context */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="sm:hidden fixed inset-0 z-[70] flex flex-col justify-end">
            <div
              className="drawer-backdrop fixed inset-0 bg-black/40"
              onClick={onClose}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Subject and question type options"
              className="relative z-10 rounded-t-3xl bg-[#FFFEFA] dark:bg-[#1F2320] border-t border-[#E4DED4] dark:border-[#313732] shadow-2xl px-4 pt-3 pb-7 max-h-[80dvh] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-[#D8D1C5] dark:bg-[#3A403B] mx-auto mb-3" />
              {content}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
