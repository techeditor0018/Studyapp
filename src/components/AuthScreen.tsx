import { ArrowRight, Compass, FileSearch, ShieldCheck } from 'lucide-react';
import { AppBrandIcon, SmartOwlHero } from './SmartOwl';
import { useStudy } from '../context/StudyContext';

export function AuthScreen() {
  const { loginWithGoogle, enterLocalMode } = useStudy();

  return (
    <div className="min-h-screen bg-[#F8F5EF] dark:bg-[#161917] text-[#232624] dark:text-[#EFECE6] grid lg:grid-cols-12 items-stretch">
      {/* Left warm botanical academic stage */}
      <div className="hidden lg:flex lg:col-span-7 flex-col justify-between p-12 bg-[#EFEAE0] dark:bg-[#1B201C] border-r border-[#E4DED4] dark:border-[#313732]">
        <div className="flex items-center gap-3">
          <AppBrandIcon className="w-10 h-10 shadow-sm" />
          <span className="font-display text-xl font-semibold tracking-tight">StudyDesk</span>
        </div>

        <div className="max-w-xl view-enter">
          <div className="mb-8 inline-block">
            <SmartOwlHero className="w-48 h-48 shadow-sm" eager />
          </div>

          <p className="text-xs font-semibold tracking-wide text-[#2E5A44] dark:text-[#7EB396] mb-3">
            CBSE Classes 9–12 · Built for Class 12 PCM
          </p>
          <h1 className="font-display text-4xl xl:text-5xl font-semibold leading-tight text-[#232624] dark:text-[#EFECE6] mb-5">
            One calm desk for papers, concepts, and steady board prep.
          </h1>
          <p className="text-base text-[#4B524D] dark:text-[#C9C6BE] leading-relaxed mb-8">
            Ask Smart Owl step-by-step doubts with clean math formatting, gather verified CBSE sample papers and marking schemes, plan your week, and track every chapter honestly from your own records.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-[#DCD4C6] dark:border-[#313732] text-sm">
            <div>
              <FileSearch className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396] mb-2" />
              <div className="font-semibold">Paper Hunter</div>
              <div className="text-xs text-[#6D746F] dark:text-[#989C95] mt-0.5">Verified CBSE PDFs & ZIP</div>
            </div>
            <div>
              <Compass className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396] mb-2" />
              <div className="font-semibold">Exam Intelligence</div>
              <div className="text-xs text-[#6D746F] dark:text-[#989C95] mt-0.5">Real paper pattern checks</div>
            </div>
            <div>
              <ShieldCheck className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396] mb-2" />
              <div className="font-semibold">Private Sync</div>
              <div className="text-xs text-[#6D746F] dark:text-[#989C95] mt-0.5">Keys stay on the server</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-[#6D746F] dark:text-[#989C95]">
          Warm ivory paper theme · Lightweight Android-ready study desk
        </div>
      </div>

      {/* Right auth card */}
      <div className="lg:col-span-5 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-14 bg-[#FFFEFA] dark:bg-[#1F2320]">
        <div className="w-full max-w-md mx-auto view-enter">
          <div className="flex flex-col items-start gap-4 mb-8 lg:hidden">
            <div className="flex items-center gap-2.5">
              <AppBrandIcon className="w-9 h-9 shadow-sm" />
              <span className="font-display text-xl font-semibold tracking-tight">StudyDesk</span>
            </div>
            <SmartOwlHero className="w-32 h-32 shadow-sm" eager />
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight mb-2">
            Open your study desk
          </h2>
          <p className="text-sm text-[#4B524D] dark:text-[#C9C6BE] mb-8 leading-relaxed">
            Sign in with Google to sync your chapters across devices, save Paper Hunter PDFs, and use Smart Owl tutoring with live search.
          </p>

          <button
            type="button"
            onClick={() => void loginWithGoogle()}
            className="btn-primary w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl text-sm"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z" />
            </svg>
            Continue with Google
          </button>

          <div className="my-6 flex items-center gap-4 text-xs text-[#6D746F] dark:text-[#989C95]">
            <div className="h-px flex-1 bg-[#E4DED4] dark:bg-[#313732]" />
            <span>or</span>
            <div className="h-px flex-1 bg-[#E4DED4] dark:bg-[#313732]" />
          </div>

          <button
            type="button"
            onClick={enterLocalMode}
            className="btn-secondary group w-full flex items-center justify-between px-4 py-3.5 rounded-xl text-sm"
          >
            <span>Explore local workspace</span>
            <ArrowRight className="w-4 h-4 text-[#6D746F] dark:text-[#C9C6BE] transition-transform duration-150 group-hover:translate-x-1" />
          </button>
          <p className="text-xs text-[#6D746F] dark:text-[#989C95] mt-3 leading-relaxed">
            Local workspace saves planner tasks, focus sessions, syllabus progress, chat drafts, and mistakes in this browser only. Sign in anytime to enable live AI tutoring, Paper Hunter downloads, and cloud sync.
          </p>
        </div>
      </div>
    </div>
  );
}
