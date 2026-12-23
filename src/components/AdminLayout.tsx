import React, { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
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
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Users,
} from 'lucide-react';
import { api, setAdminSession } from '../services/api';
import type { StaffSession } from '../types';
import { ErrorState, LoadingState } from './StateBlocks';
import { Button, InitialsAvatar, Sheet, SPRING_GLIDE, SPRING_SNAPPY } from './ui';

type StaffSessionAction = 'sign-out' | 'change-password' | null;

export interface StaffLayoutContext {
  adminUser: StaffSession;
  setAdminUser: (session: StaffSession) => void;
  sessionAction: StaffSessionAction;
  setSessionAction: (action: StaffSessionAction) => void;
}

interface NavItem {
  label: string;
  shortLabel?: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  hodAllowed?: boolean;
  group: 'Overview' | 'Setup' | 'Evaluation' | 'Portal';
}

const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true, hodAllowed: false, group: 'Overview' },
  { label: 'Classes and subjects', shortLabel: 'Classes', to: '/admin/classes', icon: BookOpen, hodAllowed: false, group: 'Setup' },
  { label: 'Teachers', to: '/admin/teachers', icon: Users, hodAllowed: false, group: 'Setup' },
  { label: 'Assignments', to: '/admin/assignments', icon: Link2, hodAllowed: false, group: 'Setup' },
  { label: 'Students and attendance', shortLabel: 'Students', to: '/admin/students', icon: FileSpreadsheet, hodAllowed: false, group: 'Setup' },
  { label: 'Forms', to: '/admin/forms', icon: ClipboardList, hodAllowed: false, group: 'Evaluation' },
  { label: 'Analysis', to: '/admin/analysis', icon: BarChart3, hodAllowed: true, group: 'Evaluation' },
];

const TEACHER_NAV: NavItem[] = [
  { label: 'My report', shortLabel: 'Report', to: '/teacher', icon: BarChart3, end: true, group: 'Portal' },
  { label: 'Change password', shortLabel: 'Password', to: '/teacher/change-password', icon: KeyRound, group: 'Portal' },
];

const COLLAPSE_STORAGE_KEY = 'sies_sidebar_collapsed';

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (item.end) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function AdminLayout({ teacherPortal = false }: { teacherPortal?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [adminUser, setAdminUser] = useState<StaffSession | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionAction, setSessionAction] = useState<StaffSessionAction>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let active = true;
    api.getStaffSession()
      .then((session) => {
        if (!active) return;
        setAdminSession(session);
        setAdminUser(session);
      })
      .catch((err: Error) => {
        if (active) setSessionError(err.message);
      });
    return () => {
      active = false;
    };
  }, [retry]);

  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  async function handleLogout() {
    setSignOutError(null);
    setMoreOpen(false);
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
      <main className="min-h-screen bg-[#EDF1F6] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md">
          {sessionError ? (
            <ErrorState
              title="Unable to load your staff session"
              message={sessionError}
              onRetry={() => {
                setSessionError(null);
                setRetry((n) => n + 1);
              }}
            />
          ) : (
            <LoadingState label="Checking your staff session…" rows={2} />
          )}
        </div>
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

  const navGroups: Array<{ label: string; items: NavItem[] }> = isTeacher
    ? [{ label: 'Portal', items: visibleNav }]
    : (['Overview', 'Setup', 'Evaluation'] as const)
        .map((group) => ({
          label: group,
          items: visibleNav.filter((i) => i.group === group),
        }))
        .filter((g) => g.items.length > 0);

  // Mobile bottom tab bar primary destinations
  const mobilePrimaryTabs: NavItem[] = isTeacher
    ? visibleNav.slice(0, 2)
    : isHod
    ? visibleNav.slice(0, 1)
    : [
        ADMIN_NAV[0], // Dashboard
        ADMIN_NAV[5], // Forms
        ADMIN_NAV[6], // Analysis
      ];

  const mobileOverflowItems = visibleNav.filter(
    (item) => !mobilePrimaryTabs.some((t) => t.to === item.to)
  );
  const moreActive = mobileOverflowItems.some((item) => isRouteActive(location.pathname, item));

  const roleSubtitle = isTeacher
    ? 'Teacher portal'
    : isHod
    ? `HOD · ${adminUser.course}`
    : 'Administration';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#EDF1F6]">
      <a
        href={`#${contentId}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[12px] focus:bg-[#0E6E78] focus:text-white focus:px-4 focus:py-2 focus:min-h-[44px] focus:flex focus:items-center"
      >
        Skip to main content
      </a>

      {/* Mobile Slim Frosted Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 frosted-bar border-b border-[#101A2E]/[0.06] h-14 px-4 flex items-center justify-between gap-3">
        <Link
          to={mustChangePassword ? '/teacher/change-password' : homePath}
          className="inline-flex items-center gap-2.5 min-w-0"
        >
          <span
            className="w-8 h-8 rounded-[10px] bg-[#101A2E] text-white flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <GraduationCap className="w-[18px] h-[18px]" />
          </span>
          <span className="font-heading text-[15px] font-bold text-[#101A2E] truncate">
            SIES Evaluation
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="Open account and menu"
          className="min-w-[44px] min-h-[44px] -mr-1.5 rounded-full flex items-center justify-center hover:bg-[#101A2E]/[0.05] cursor-pointer"
        >
          <InitialsAvatar name={adminUser.name} size="sm" tone="navy" />
        </button>
      </header>

      {/* Desktop Floating Inset Navy Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 84 : 264 }}
        transition={SPRING_GLIDE}
        className="hidden lg:block shrink-0 p-3.5 pr-0 sticky top-0 h-screen z-30"
      >
        <div className="h-full rounded-[20px] bg-[#101A2E] text-white shadow-[var(--shadow-floating)] flex flex-col overflow-hidden">
          {/* Brand row */}
          <div className={`px-4 pt-5 pb-4 flex items-center ${collapsed ? 'justify-center' : 'justify-between gap-2'}`}>
            <Link
              to={mustChangePassword ? '/teacher/change-password' : homePath}
              className="inline-flex items-center gap-3 min-w-0"
              title="SIES Evaluation"
            >
              <span
                className="w-9 h-9 rounded-[12px] bg-[#0E6E78] flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <GraduationCap className="w-5 h-5 text-white" />
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="font-heading text-[15px] font-bold text-white leading-tight truncate">
                    SIES Evaluation
                  </p>
                  <p className="text-[12px] text-white/60 truncate mt-0.5">{roleSubtitle}</p>
                </div>
              )}
            </Link>
            {!collapsed && (
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="min-w-[34px] min-h-[34px] rounded-[10px] flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <div className="px-3 pb-2 flex justify-center">
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="min-w-[44px] min-h-[36px] rounded-[10px] flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Grouped navigation with sliding active indicator */}
          <nav
            aria-label={isTeacher ? 'Teacher navigation' : 'Admin navigation'}
            className="flex-1 px-2.5 py-2 overflow-y-auto space-y-5"
          >
            {navGroups.map((group) => (
              <div key={group.label} className="space-y-1">
                {!collapsed && (
                  <p className="px-3 pb-1 text-[12px] font-medium text-white/45 select-none">
                    {group.label}
                  </p>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(location.pathname, item);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={collapsed ? item.label : undefined}
                      className={`relative min-h-[44px] rounded-[12px] flex items-center text-[14px] font-medium transition-colors whitespace-nowrap ${
                        collapsed ? 'justify-center px-0' : 'gap-3 px-3'
                      } ${active ? 'text-white' : 'text-white/70 hover:text-white hover:bg-white/[0.06]'}`}
                    >
                      {active && (
                        <motion.span
                          layoutId="admin-sidebar-active"
                          transition={SPRING_GLIDE}
                          className="absolute inset-0 rounded-[12px] bg-[#0E6E78]"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="relative z-10 w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                      {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Profile & Sign Out */}
          <div className="p-3 border-t border-white/[0.08] space-y-2">
            <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3 px-1.5 py-1'}`}>
              <InitialsAvatar name={adminUser.name} size="sm" tone="teal" />
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-white truncate">{adminUser.name}</p>
                  <p className="text-[11px] text-white/55 truncate">{adminUser.designation}</p>
                </div>
              )}
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              onClick={handleLogout}
              disabled={sessionAction !== null}
              title={collapsed ? signOutLabel : undefined}
              aria-label={signOutLabel}
              className={`w-full min-h-[44px] rounded-[12px] bg-white/[0.06] hover:bg-white/[0.12] text-[13px] font-medium text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-55 ${
                collapsed ? 'px-0' : 'px-3'
              }`}
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span>{signOutLabel}</span>}
            </motion.button>
          </div>
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main
          id={contentId}
          className="flex-1 px-4 pt-5 pb-24 sm:px-6 sm:pt-7 lg:px-10 lg:pt-8 lg:pb-12 max-w-[1320px] w-full mx-auto"
        >
          <AnimatePresence>
            {signOutError && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mb-4 rounded-[14px] bg-[#FCECEB] px-4 py-3 text-[14px] font-medium text-[#7F1D1D]"
              >
                {signOutError}
              </motion.p>
            )}
          </AnimatePresence>
          <Outlet
            context={
              { adminUser, setAdminUser, sessionAction, setSessionAction } satisfies StaffLayoutContext
            }
          />
        </main>
      </div>

      {/* Mobile Frosted Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 frosted-bar border-t border-[#101A2E]/[0.08] px-2 pt-1.5 pb-safe"
      >
        <div
          className="grid gap-1 items-center"
          style={{
            gridTemplateColumns: `repeat(${mobilePrimaryTabs.length + 1}, minmax(0, 1fr))`,
          }}
        >
          {mobilePrimaryTabs.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(location.pathname, item);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={`relative min-h-[48px] rounded-[14px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-[#0E6E78]' : 'text-[#101A2E]/60'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-tab-active"
                    transition={SPRING_GLIDE}
                    className="absolute inset-x-2 inset-y-0.5 rounded-[12px] bg-[#E6F2F3]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="relative z-10 w-[20px] h-[20px]" aria-hidden="true" />
                <span className="relative z-10 leading-none truncate max-w-full px-1">
                  {item.shortLabel ?? item.label}
                </span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            className={`relative min-h-[48px] rounded-[14px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              moreOpen || moreActive ? 'text-[#0E6E78]' : 'text-[#101A2E]/60'
            }`}
          >
            {(moreOpen || moreActive) && (
              <motion.span
                layoutId="mobile-tab-active"
                transition={SPRING_GLIDE}
                className="absolute inset-x-2 inset-y-0.5 rounded-[12px] bg-[#E6F2F3]"
                aria-hidden="true"
              />
            )}
            <MoreHorizontal className="relative z-10 w-[20px] h-[20px]" aria-hidden="true" />
            <span className="relative z-10 leading-none">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Frosted Bottom Sheet */}
      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Menu"
      >
        <div className="space-y-5">
          <div className="rounded-[16px] bg-[#F5F7FA] p-3.5 flex items-center gap-3">
            <InitialsAvatar name={adminUser.name} size="lg" tone="navy" />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-[#101A2E] truncate">{adminUser.name}</p>
              <p className="text-[13px] text-[#101A2E]/60 truncate">
                {adminUser.designation} · {roleSubtitle}
              </p>
            </div>
          </div>

          {mobileOverflowItems.length > 0 && (
            <div className="rounded-[16px] bg-[#F5F7FA] divide-y divide-[#101A2E]/[0.06] overflow-hidden">
              {mobileOverflowItems.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(location.pathname, item);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMoreOpen(false)}
                    className={`min-h-[52px] px-4 flex items-center gap-3 text-[15px] font-medium transition-colors ${
                      active
                        ? 'bg-[#E6F2F3] text-[#0A565E]'
                        : 'text-[#101A2E] hover:bg-[#101A2E]/[0.04]'
                    }`}
                  >
                    <Icon className="w-[19px] h-[19px] shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          )}

          <Button
            variant="danger-subtle"
            size="lg"
            fullWidth
            onClick={handleLogout}
            loading={sessionAction === 'sign-out'}
            loadingLabel="Signing out…"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
