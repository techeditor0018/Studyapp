import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarDays,
  ChevronDown,
  Clock,
  FileSearch,
  FolderOpen,
  GraduationCap,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  NotebookPen,
  Pause,
  Play,
  Settings,
  Sigma,
  Sun,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppBrandIcon, SmartOwlAvatar, SmartOwlHero } from './components/SmartOwl';
import { UserAvatar } from './components/UserAvatar';
import { StudyProvider, useStudy } from './context/StudyContext';
import { formatDurationClock } from './utils/studyLogic';
import { AiTeacherView } from './views/AiTeacherView';
import { DashboardView } from './views/DashboardView';
import { DerivationLibraryView } from './views/DerivationLibraryView';
import { ExamIntelligenceView } from './views/ExamIntelligenceView';
import { ExamSimulatorView } from './views/ExamSimulatorView';
import { FocusCenterView } from './views/FocusCenterView';
import { LibraryView } from './views/LibraryView';
import { PaperHunterView } from './views/PaperHunterView';
import { ProgressView } from './views/ProgressView';
import { SettingsView } from './views/SettingsView';
import { SmartPlannerView } from './views/SmartPlannerView';
import { StudyStudioView } from './views/StudyStudioView';
import type { NavSection } from './types';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  group: 'main' | 'tools' | 'account';
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', group: 'main', icon: Home },
  { id: 'tutor', label: 'AI Teacher', shortLabel: 'Teacher', group: 'main', icon: MessageSquare },
  { id: 'planner', label: 'Study Planner', shortLabel: 'Planner', group: 'main', icon: CalendarDays },
  { id: 'paper_hunter', label: 'Paper Hunter', shortLabel: 'Papers', group: 'main', icon: FileSearch },
  { id: 'derivations', label: 'Derivations', shortLabel: 'Derive', group: 'tools', icon: Sigma },
  { id: 'studio', label: 'Study Studio', shortLabel: 'Studio', group: 'tools', icon: NotebookPen },
  { id: 'focus', label: 'Focus Center', shortLabel: 'Focus', group: 'tools', icon: Clock },
  { id: 'exam_intelligence', label: 'Exam Intelligence', shortLabel: 'Intel', group: 'tools', icon: Award },
  { id: 'exam_simulator', label: 'Exam Simulator', shortLabel: 'Exams', group: 'tools', icon: GraduationCap },
  { id: 'library', label: 'My Library', shortLabel: 'Library', group: 'tools', icon: FolderOpen },
  { id: 'progress', label: 'Progress & Memory', shortLabel: 'Progress', group: 'tools', icon: BarChart3 },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', group: 'account', icon: Settings },
];

const MORE_DRAWER_ITEMS = NAV_ITEMS.filter(
  (n) => !['dashboard', 'tutor', 'planner', 'paper_hunter'].includes(n.id)
);

function WorkspaceShell() {
  const {
    user,
    authReady,
    isLocalMode,
    activeNav,
    setActiveNav,
    theme,
    toggleTheme,
    profile,
    timer,
    setTimer,
    toasts,
    dismissToast,
    logout,
    loginWithGoogle,
  } = useStudy();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const navHistoryRef = useRef<NavSection[]>([]);
  const activeNavRef = useRef<NavSection>(activeNav);
  const mobileMenuOpenRef = useRef(mobileMenuOpen);
  const profileMenuOpenRef = useRef(profileMenuOpen);

  useEffect(() => {
    activeNavRef.current = activeNav;
  }, [activeNav]);

  useEffect(() => {
    mobileMenuOpenRef.current = mobileMenuOpen;
  }, [mobileMenuOpen]);

  useEffect(() => {
    profileMenuOpenRef.current = profileMenuOpen;
  }, [profileMenuOpen]);

  useEffect(() => {
    const handleStepBack = (): boolean => {
      if (mobileMenuOpenRef.current) {
        setMobileMenuOpen(false);
        return true;
      }
      if (profileMenuOpenRef.current) {
        setProfileMenuOpen(false);
        return true;
      }
      const prev = navHistoryRef.current.pop();
      if (prev) {
        setActiveNav(prev);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      }
      if (activeNavRef.current !== 'dashboard') {
        setActiveNav('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      }
      return false;
    };

    const onPopState = () => {
      handleStepBack();
    };
    window.addEventListener('popstate', onPopState);

    let removeCapListener: (() => void) | null = null;
    const capApp = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            App?: {
              addListener?: (
                eventName: 'backButton',
                listener: () => void
              ) => Promise<{ remove?: () => void }> | { remove?: () => void };
              exitApp?: () => void;
            };
          };
        };
      }
    ).Capacitor?.Plugins?.App;

    if (capApp?.addListener) {
      let cancelled = false;
      Promise.resolve(
        capApp.addListener('backButton', () => {
          const handled = handleStepBack();
          if (!handled) {
            capApp.exitApp?.();
          }
        })
      )
        .then((handle) => {
          if (cancelled) {
            handle?.remove?.();
          } else if (handle?.remove) {
            removeCapListener = () => handle.remove?.();
          }
        })
        .catch(() => {
          // ignore if Capacitor App plugin is unavailable in web browser
        });
      return () => {
        cancelled = true;
        window.removeEventListener('popstate', onPopState);
        removeCapListener?.();
      };
    }

    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [setActiveNav]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3.5 bg-[#F8F5EF] dark:bg-[#161917] text-[#4B524D] dark:text-[#C9C6BE] text-sm">
        <SmartOwlHero className="w-24 h-24" eager />
        <span className="font-medium">Opening your study desk…</span>
      </div>
    );
  }

  if (!user && !isLocalMode) {
    return <AuthScreen />;
  }

  const activeItem = NAV_ITEMS.find((n) => n.id === activeNav) || NAV_ITEMS[0];

  const navigate = (nav: NavSection) => {
    if (nav !== activeNav) {
      navHistoryRef.current = [...navHistoryRef.current.slice(-19), activeNav];
      try {
        window.history.pushState({ studydeskNav: nav }, '');
      } catch {
        // ignore history restrictions
      }
    }
    setActiveNav(nav);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderView = () => {
    switch (activeNav) {
      case 'dashboard': return <DashboardView />;
      case 'tutor': return <AiTeacherView />;
      case 'derivations': return <DerivationLibraryView />;
      case 'studio': return <StudyStudioView />;
      case 'paper_hunter': return <PaperHunterView />;
      case 'exam_intelligence': return <ExamIntelligenceView />;
      case 'planner': return <SmartPlannerView />;
      case 'focus': return <FocusCenterView />;
      case 'exam_simulator': return <ExamSimulatorView />;
      case 'library': return <LibraryView />;
      case 'progress': return <ProgressView />;
      case 'settings': return <SettingsView />;
      default: return <DashboardView />;
    }
  };

  const timerDisplay = formatDurationClock(
    timer.mode === 'stopwatch'
      ? timer.elapsedSec
      : Math.max(0, timer.targetSec - timer.elapsedSec)
  );

  const renderNavSection = (items: typeof NAV_ITEMS) =>
    items.map((item) => {
      const active = activeNav === item.id;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => navigate(item.id)}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] whitespace-nowrap ${
            active
              ? 'bg-[#2E5A44] dark:bg-[#4E8B6B] text-white font-semibold shadow-[0_2px_8px_rgba(46,90,68,0.22)]'
              : 'text-[#4B524D] dark:text-[#C9C6BE] hover:bg-[#E7E1D6] dark:hover:bg-[#252A26] hover:text-[#232624] dark:hover:text-[#EFECE6] font-medium'
          }`}
        >
          <item.icon className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate">{item.label}</span>
        </button>
      );
    });

  return (
    <div className="min-h-screen bg-[#F8F5EF] dark:bg-[#161917] text-[#232624] dark:text-[#EFECE6] flex">
      {/* Desktop Sidebar — warm cream academic navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-[#E4DED4] dark:border-[#313732] bg-[#F2EEE6] dark:bg-[#1A1E1B] z-30">
        <div className="px-5 py-5 flex items-center gap-3">
          <AppBrandIcon className="w-10 h-10 shadow-sm" />
          <div>
            <div className="font-display text-lg font-semibold tracking-tight leading-none text-[#232624] dark:text-[#EFECE6]">
              StudyDesk
            </div>
            <div className="text-[11px] text-[#6D746F] dark:text-[#989C95] mt-1">
              Class {profile.studentClass} · {profile.board}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3.5 py-2 space-y-5" aria-label="Main navigation">
          <div className="space-y-1">{renderNavSection(NAV_ITEMS.filter((i) => i.group === 'main'))}</div>
          <div className="space-y-1 pt-3 border-t border-[#E4DED4] dark:border-[#313732]">
            {renderNavSection(NAV_ITEMS.filter((i) => i.group === 'tools'))}
          </div>
          <div className="space-y-1 pt-3 border-t border-[#E4DED4] dark:border-[#313732]">
            {renderNavSection(NAV_ITEMS.filter((i) => i.group === 'account'))}
          </div>
        </nav>

        {/* Bottom user profile row */}
        <div className="p-4 border-t border-[#E4DED4] dark:border-[#313732] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar
              name={profile.displayName}
              photoUrl={user?.photoURL}
              className="w-8 h-8"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{profile.displayName}</div>
              <div className="text-[11px] text-[#6D746F] dark:text-[#989C95] truncate">
                {user ? 'Cloud sync active' : 'Local browser desk'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="btn-secondary p-2 rounded-xl shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Desktop clean top bar */}
        <header className="hidden lg:flex sticky top-0 z-20 h-16 px-8 items-center justify-between bg-[#F8F5EF]/95 dark:bg-[#161917]/95 backdrop-blur border-b border-[#E4DED4]/80 dark:border-[#313732]/80">
          <h2 className="font-display text-lg font-semibold text-[#232624] dark:text-[#EFECE6] whitespace-nowrap">
            {activeItem.label}
          </h2>

          <div className="flex items-center gap-3 relative">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="btn-secondary p-2 rounded-xl"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-xl bg-[#FFFEFA] dark:bg-[#1F2320] border border-[#E4DED4] dark:border-[#313732] hover:border-[#CFC7B9] dark:hover:border-[#4A524C] shadow-xs"
            >
              <UserAvatar
                name={profile.displayName}
                photoUrl={user?.photoURL}
                className="w-8 h-8"
              />
              <div className="text-left leading-tight">
                <div className="text-xs font-semibold text-[#232624] dark:text-[#EFECE6] max-w-[130px] truncate">
                  {profile.displayName}
                </div>
                <div className="text-[10px] text-[#6D746F] dark:text-[#989C95]">Student</div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-[#6D746F]" />
            </button>

            {profileMenuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setProfileMenuOpen(false)} />
                <div className="toast-enter absolute right-0 top-12 z-20 w-56 rounded-2xl desk-card p-1.5 space-y-0.5">
                  <div className="flex items-center gap-2.5 px-3 py-2 border-b border-[#E4DED4] dark:border-[#313732] mb-1">
                    <UserAvatar
                      name={profile.displayName}
                      photoUrl={user?.photoURL}
                      className="w-8 h-8"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold desk-text truncate">
                        {profile.displayName}
                      </div>
                      <div className="text-[10px] desk-text-muted truncate">
                        Class {profile.studentClass} · {profile.board}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('planner')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-left hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]"
                  >
                    <CalendarDays className="w-3.5 h-3.5 text-[#2E5A44] dark:text-[#7EB396]" />
                    Study Planner
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('settings')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-left hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#2E5A44] dark:text-[#7EB396]" />
                    Settings & AI Keys
                  </button>
                  <div className="my-1 border-t border-[#E4DED4] dark:border-[#313732]" />
                  {user ? (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-left text-red-700 dark:text-red-400 hover:bg-red-500/10"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void loginWithGoogle();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-left text-[#2E5A44] dark:text-[#7EB396] hover:bg-[#E5EFE8] dark:hover:bg-[#2A3B31]"
                    >
                      <SmartOwlAvatar className="w-4 h-4" />
                      Sign in with Google
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </header>

        {/* Compact mobile top bar */}
        <header className="lg:hidden sticky top-0 z-20 h-13 px-4 flex items-center justify-between border-b border-[#E4DED4] dark:border-[#313732] bg-[#F8F5EF]/95 dark:bg-[#161917]/95 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <AppBrandIcon className="w-8 h-8 shadow-xs" />
            <span className="font-display text-base font-semibold whitespace-nowrap">StudyDesk</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="btn-secondary p-2 rounded-xl"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main
          className={`flex-1 w-full mx-auto ${
            activeNav === 'tutor'
              ? 'max-w-[1440px] px-0 sm:px-3 lg:px-5 pt-0 sm:pt-2 pb-24 lg:pb-3'
              : 'max-w-6xl px-4 sm:px-6 lg:px-8 py-6 pb-28 lg:pb-12'
          }`}
        >
          <div key={activeNav} className="view-enter">
            {renderView()}
          </div>
        </main>
      </div>

      {/* Mobile Floating Rounded Bottom Dock with Raised Center Smart Owl Button */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-30 flex justify-center pointer-events-none">
        <nav
          aria-label="Mobile navigation"
          className="mobile-dock pointer-events-auto relative w-full max-w-md h-15 rounded-full px-2 grid grid-cols-5 items-center"
        >
          {/* Home */}
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            aria-label="Home"
            className={`flex flex-col items-center justify-center gap-0.5 h-11 rounded-full text-[10px] font-medium ${
              activeNav === 'dashboard'
                ? 'bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#2E5A44] dark:text-[#D7EBDF]'
                : 'text-[#6D746F] dark:text-[#989C95]'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>

          {/* Planner */}
          <button
            type="button"
            onClick={() => navigate('planner')}
            aria-label="Planner"
            className={`flex flex-col items-center justify-center gap-0.5 h-11 rounded-full text-[10px] font-medium ${
              activeNav === 'planner'
                ? 'bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#2E5A44] dark:text-[#D7EBDF]'
                : 'text-[#6D746F] dark:text-[#989C95]'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Planner</span>
          </button>

          {/* Raised Center Smart Owl AI Teacher Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => navigate('tutor')}
              aria-label="Open Smart Owl AI Teacher"
              className={`-mt-6 w-14 h-14 rounded-full p-1 flex items-center justify-center border-4 border-[#F8F5EF] dark:border-[#161917] shadow-[0_6px_18px_rgba(46,90,68,0.34)] ${
                activeNav === 'tutor'
                  ? 'bg-[#1F4432] dark:bg-[#5E9C7C] scale-105'
                  : 'bg-[#2E5A44] dark:bg-[#4E8B6B]'
              }`}
            >
              <SmartOwlAvatar className="w-full h-full" eager />
            </button>
          </div>

          {/* Papers */}
          <button
            type="button"
            onClick={() => navigate('paper_hunter')}
            aria-label="Papers"
            className={`flex flex-col items-center justify-center gap-0.5 h-11 rounded-full text-[10px] font-medium ${
              activeNav === 'paper_hunter'
                ? 'bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#2E5A44] dark:text-[#D7EBDF]'
                : 'text-[#6D746F] dark:text-[#989C95]'
            }`}
          >
            <FileSearch className="w-4 h-4" />
            <span>Papers</span>
          </button>

          {/* More */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="More features"
            className={`flex flex-col items-center justify-center gap-0.5 h-11 rounded-full text-[10px] font-medium ${
              MORE_DRAWER_ITEMS.some((i) => i.id === activeNav)
                ? 'bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#2E5A44] dark:text-[#D7EBDF]'
                : 'text-[#6D746F] dark:text-[#989C95]'
            }`}
          >
            <Menu className="w-4 h-4" />
            <span>More</span>
          </button>
        </nav>
      </div>

      {/* Mobile "More" Drawer */}
      {mobileMenuOpen && (
        <div
          className="drawer-backdrop lg:hidden fixed inset-0 z-50 bg-black/45 flex justify-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="drawer-panel w-76 max-w-[85vw] bg-[#F8F5EF] dark:bg-[#1A1E1B] h-full p-5 flex flex-col border-l border-[#E4DED4] dark:border-[#313732] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E4DED4] dark:border-[#313732]">
              <div className="flex items-center gap-2.5">
                <AppBrandIcon className="w-6 h-6" />
                <span className="font-display font-semibold text-base">More Study Tools</span>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-secondary p-2 rounded-xl"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 space-y-2">
              {MORE_DRAWER_ITEMS.map((item) => {
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm border ${
                      active
                        ? 'bg-[#2E5A44] dark:bg-[#4E8B6B] border-transparent text-white font-semibold shadow-sm'
                        : 'bg-[#FFFEFA] dark:bg-[#1F2320] border-[#E4DED4] dark:border-[#313732] text-[#232624] dark:text-[#EFECE6]'
                    }`}
                  >
                    <item.icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-3 border-t border-[#E4DED4] dark:border-[#313732] flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold">{profile.displayName}</div>
                <div className="text-[#6D746F] dark:text-[#989C95]">Class {profile.studentClass} · {user ? 'Synced' : 'Local'}</div>
              </div>
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logout();
                  }}
                  className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-red-700 dark:text-red-400"
                >
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void loginWithGoogle();
                  }}
                  className="btn-primary px-3 py-1.5 rounded-lg text-xs"
                >
                  Sign in
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Optional Floating Mini-Timer */}
      {timer.floatingVisible && (
        <div className="toast-enter fixed bottom-22 lg:bottom-5 right-4 z-40 rounded-2xl desk-card px-4 py-2.5 flex items-center gap-3 shadow-lg">
          <button
            type="button"
            onClick={() => navigate('focus')}
            className="text-left"
          >
            <div className="text-[11px] text-[#6D746F] dark:text-[#989C95]">{timer.subjectName}</div>
            <div className="font-mono tabular-nums text-sm font-semibold">{timerDisplay}</div>
          </button>
          <button
            type="button"
            aria-label={timer.running ? 'Pause mini timer' : 'Start mini timer'}
            onClick={() =>
              setTimer((prev) => ({
                ...prev,
                running: !prev.running,
                startedAtIso: prev.startedAtIso || new Date().toISOString(),
              }))
            }
            className="btn-primary p-2 rounded-xl"
          >
            {timer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            aria-label="Hide mini timer"
            onClick={() => setTimer((prev) => ({ ...prev, floatingVisible: false }))}
            className="text-[#6D746F] hover:text-[#232624] dark:hover:text-white p-1 rounded-md"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="fixed top-4 right-4 z-50 space-y-2 max-w-sm w-[calc(100vw-2rem)]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`toast-enter rounded-xl border px-4 py-3 text-xs font-medium shadow-lg flex items-start justify-between gap-3 ${
                t.kind === 'error'
                  ? 'bg-[#FDF2F2] border-[#E8B4B4] text-[#8F2424] dark:bg-[#2B1919] dark:border-[#6B3333] dark:text-[#F8C6C6]'
                  : t.kind === 'success'
                    ? 'bg-[#EBF4EE] border-[#B4D4BE] text-[#1F4432] dark:bg-[#192820] dark:border-[#39624B] dark:text-[#CFE7D7]'
                    : 'bg-[#FFFEFA] border-[#CFC7B9] text-[#232624] dark:bg-[#242925] dark:border-[#4A524C] dark:text-[#EFECE6]'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="opacity-70 hover:opacity-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudyProvider>
        <WorkspaceShell />
      </StudyProvider>
    </ErrorBoundary>
  );
}
