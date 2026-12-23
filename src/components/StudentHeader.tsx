import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronLeft, GraduationCap, LogOut } from 'lucide-react';
import type { StudentRecord } from '../types';
import { InitialsAvatar, SPRING_SNAPPY } from './ui';

export function StudentHeader({
  student,
  onLogout,
  backToDashboard = false,
}: {
  student?: Omit<StudentRecord, 'password'> | null;
  onLogout?: () => void;
  backToDashboard?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 glass-bar border-b border-[#101A2E]/[0.06]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[12px] focus:bg-[#0E6E78] focus:text-white focus:px-4 focus:py-2 focus:min-h-[44px] focus:flex focus:items-center"
      >
        Skip to main content
      </a>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          {backToDashboard ? (
            <Link
              to="/dashboard"
              className="min-h-[44px] -ml-2 px-2.5 rounded-full inline-flex items-center gap-1 text-[14px] font-medium text-[#0E6E78] hover:bg-[#0E6E78]/[0.08] transition-colors whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
          ) : (
            <Link
              to={student ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-2.5 min-w-0 group"
            >
              <span
                className="w-8 h-8 rounded-[10px] bg-[#101A2E] text-white flex items-center justify-center shrink-0 transition-transform group-hover:scale-[1.04]"
                aria-hidden="true"
              >
                <GraduationCap className="w-[18px] h-[18px]" />
              </span>
              <span className="font-heading text-[16px] font-bold text-[#101A2E] truncate whitespace-nowrap">
                SIES Evaluation
              </span>
            </Link>
          )}
        </div>

        {(student || onLogout) && (
          <div className="relative shrink-0" ref={menuRef}>
            {student ? (
              <>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label="Open student profile menu"
                  className={`min-h-[44px] pl-1.5 pr-2.5 rounded-full inline-flex items-center gap-2.5 transition-colors cursor-pointer ${
                    menuOpen
                      ? 'bg-[#E4F1F2] text-[#0A565E]'
                      : 'hover:bg-[#101A2E]/[0.05] text-[#101A2E]'
                  }`}
                >
                  <InitialsAvatar name={student.name} size="sm" tone="teal" />
                  <span className="hidden sm:flex flex-col items-start text-left leading-tight">
                    <span className="text-[13px] font-semibold max-w-[160px] truncate">
                      {student.name}
                    </span>
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        menuOpen ? 'text-[#0A565E]/80' : 'text-[#101A2E]/55'
                      }`}
                    >
                      {student.rollNumber}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      menuOpen ? 'rotate-180 text-[#0E6E78]' : 'text-[#101A2E]/50'
                    }`}
                    aria-hidden="true"
                  />
                </motion.button>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      role="menu"
                      aria-label="Student account"
                      initial={{ opacity: 0, y: -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                      style={{ transformOrigin: 'top right' }}
                      className="absolute right-0 mt-2 w-64 rounded-[20px] glass-sheet shadow-sheet border border-[#101A2E]/[0.06] overflow-hidden z-40"
                    >
                      <div className="px-4 py-3.5 border-b border-[#101A2E]/[0.06] flex items-center gap-3">
                        <InitialsAvatar name={student.name} size="md" tone="navy" />
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-[#101A2E] truncate">
                            {student.name}
                          </p>
                          <p className="text-[12px] text-[#101A2E]/60 tabular-nums mt-0.5">
                            {student.rollNumber}
                          </p>
                        </div>
                      </div>
                      {onLogout && (
                        <div className="p-2">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onLogout();
                            }}
                            className="w-full min-h-[44px] px-3.5 rounded-[12px] flex items-center gap-2.5 text-[14px] font-medium text-[#B42318] hover:bg-[#FEF3F2] transition-colors cursor-pointer"
                          >
                            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>Sign out</span>
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            ) : onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[44px] px-3.5 rounded-full text-[14px] font-medium text-[#101A2E]/75 hover:text-[#101A2E] hover:bg-[#101A2E]/[0.06] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            ) : null}
          </div>
        )}
      </div>
    </header>
  );
}
