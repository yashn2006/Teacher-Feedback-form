import React, { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { api, setAdminSession } from '../services/api';
import type { StaffSession } from '../types';
import { ErrorState, LoadingState } from './StateBlocks';

type StaffSessionAction = 'sign-out' | 'change-password' | null;

export interface StaffLayoutContext {
  adminUser: StaffSession;
  setAdminUser: (session: StaffSession) => void;
  sessionAction: StaffSessionAction;
  setSessionAction: (action: StaffSessionAction) => void;
}

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  hodAllowed?: boolean;
}

const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true, hodAllowed: false },
  { label: 'Classes and subjects', to: '/admin/classes', icon: BookOpen, hodAllowed: false },
  { label: 'Teachers', to: '/admin/teachers', icon: Users, hodAllowed: false },
  { label: 'Assignments', to: '/admin/assignments', icon: Link2, hodAllowed: false },
  { label: 'Students and attendance', to: '/admin/students', icon: FileSpreadsheet, hodAllowed: false },
  { label: 'Forms', to: '/admin/forms', icon: ClipboardList, hodAllowed: false },
  { label: 'Analysis', to: '/admin/analysis', icon: BarChart3, hodAllowed: true },
];

const TEACHER_NAV: NavItem[] = [
  { label: 'My report', to: '/teacher', icon: BarChart3, end: true },
  { label: 'Change password', to: '/teacher/change-password', icon: KeyRound },
];

export function AdminLayout({ teacherPortal = false }: { teacherPortal?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [adminUser, setAdminUser] = useState<StaffSession | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionAction, setSessionAction] = useState<StaffSessionAction>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    let active = true;
    api.getStaffSession()
      .then((session) => {
        if (!active) return;
        setAdminSession(session);
        setAdminUser(session);
      })
      .catch((err: Error) => { if (active) setSessionError(err.message); });
    return () => { active = false; };
  }, [retry]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  async function handleLogout() {
    setSignOutError(null);
    setDrawerOpen(false);
    setSessionAction('sign-out');
    try {
      await api.staffLogout();
      navigate('/admin/login', { replace: true });
    } catch (err) {
      setSignOutError(err instanceof Error ? err.message : 'Unable to sign out.');
    } finally {
      setSessionAction(null);
    }
  }

  if (!adminUser) {
    return (
      <main className="mx-auto max-w-xl p-4 sm:p-6">
        {sessionError ? (
          <ErrorState title="Unable to load your staff session" message={sessionError} onRetry={() => {
            setSessionError(null);
            setRetry((n) => n + 1);
          }} />
        ) : <LoadingState label="Checking your staff session…" rows={0} />}
      </main>
    );
  }

  const isTeacher = adminUser.role === 'teacher';
  const isHod = adminUser.role === 'hod';
  if (isTeacher !== teacherPortal) return <Navigate to={isTeacher ? '/teacher' : '/admin'} replace />;
  if (isHod && !/^\/admin\/analysis(?:\/|$)/i.test(location.pathname)) {
    return <Navigate to="/admin/analysis" replace />;
  }
  const mustChangePassword = isTeacher && adminUser.mustChangePassword;
  if (mustChangePassword && location.pathname !== '/teacher/change-password') {
    return <Navigate to="/teacher/change-password" replace />;
  }

  const homePath = isTeacher ? '/teacher' : isHod ? '/admin/analysis' : '/admin';
  const contentId = isTeacher ? 'teacher-main-content' : 'admin-main-content';
  const signOutLabel = sessionAction === 'sign-out' ? 'Signing out…' : 'Sign out';
  const visibleNav = isTeacher
    ? TEACHER_NAV.filter((item) => !mustChangePassword || item.to === '/teacher/change-password')
    : ADMIN_NAV.filter((item) => !isHod || item.hodAllowed);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F1B2D] text-white">
      <div className="px-5 py-5 border-b border-[#1E3250] flex items-center gap-3">
        <div className="w-9 h-9 bg-[#0B6E79] flex items-center justify-center shrink-0" aria-hidden="true">
          <GraduationCap className="w-5 h-5 text-white" />
        </div>
        <div className="min-w-0">
          <p className="font-heading text-sm font-bold text-white leading-tight truncate">
            SIES Evaluation
          </p>
          <p className="text-xs text-slate-300 truncate mt-0.5">
            {isTeacher ? 'Teacher portal' : isHod ? `HOD · ${adminUser.course}` : 'Administration'}
          </p>
        </div>
      </div>

      <nav aria-label={isTeacher ? 'Teacher navigation' : 'Admin navigation'} className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `min-h-[44px] px-3.5 py-2.5 flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0B6E79] text-white'
                    : 'text-slate-200 hover:bg-[#1A2B45] hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#1E3250] space-y-3">
        <div className="text-xs">
          <p className="font-semibold text-white truncate">{adminUser.name}</p>
          <p className="text-slate-300 truncate mt-0.5">{adminUser.designation}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={sessionAction !== null}
          className="w-full min-h-[44px] px-3.5 py-2 border border-slate-600 text-sm font-medium text-white hover:bg-[#1A2B45] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>{signOutLabel}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#EDF1F5]">
      <a
        href={`#${contentId}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#0B6E79] focus:text-white focus:px-4 focus:py-2 focus:min-h-[44px] focus:flex focus:items-center"
      >
        Skip to main content
      </a>

      {/* Mobile Top Header */}
      <header className="lg:hidden bg-[#0F1B2D] text-white border-b border-[#1E3250] px-4 min-h-[60px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
            className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-white hover:bg-[#1A2B45] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link to={mustChangePassword ? '/teacher/change-password' : homePath} className="font-heading text-base font-semibold truncate">
            SIES Teacher Evaluation
          </Link>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={sessionAction !== null}
          aria-label={signOutLabel}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-200 hover:text-white cursor-pointer disabled:opacity-60"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="w-[270px] max-w-[85vw] h-full shadow-xl relative z-10">
            {sidebarContent}
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3 right-3 min-w-[44px] min-h-[44px] flex items-center justify-center text-white hover:bg-[#1A2B45] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Desktop Fixed-Width Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 border-r border-[#1E3250] bg-[#0F1B2D]">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Context Top Strip */}
        <div className="hidden lg:flex bg-[#0F1B2D] text-white border-b border-[#1E3250] px-8 min-h-[64px] items-center justify-between gap-4">
          <p className="font-heading text-base font-semibold tracking-tight">
            SIES Teacher Evaluation System
          </p>
          <div className="flex items-center gap-4 text-xs text-slate-300">
            <span>
              Role: <strong className="text-white uppercase">{adminUser.role}</strong>
            </span>
            {adminUser.course && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Course Scope: <strong className="text-white">{adminUser.course}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        <main id={contentId} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full">
          {signOutError && <p role="alert" className="mb-4 border border-red-300 bg-red-50 p-3 text-sm text-red-800">{signOutError}</p>}
          <Outlet context={{ adminUser, setAdminUser, sessionAction, setSessionAction } satisfies StaffLayoutContext} />
        </main>
      </div>
    </div>
  );
}
