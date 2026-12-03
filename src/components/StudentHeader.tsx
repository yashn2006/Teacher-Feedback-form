import React from 'react';
import { Link } from 'react-router-dom';
import { LogOut, GraduationCap } from 'lucide-react';
import { StudentRecord } from '../types';

export function StudentHeader({
  student,
  onLogout,
  backToDashboard = false,
}: {
  student?: Omit<StudentRecord, 'password'> | null;
  onLogout?: () => void;
  backToDashboard?: boolean;
}) {
  return (
    <header className="bg-[#0F1B2D] text-white border-b border-[#1E3250]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#0B6E79] focus:text-white focus:px-4 focus:py-2 focus:min-h-[44px] focus:flex focus:items-center"
      >
        Skip to main content
      </a>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-[64px] py-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 bg-[#0B6E79] flex items-center justify-center shrink-0" aria-hidden="true">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <Link
            to={student ? '/dashboard' : '/login'}
            className="font-heading text-base sm:text-lg font-semibold tracking-tight text-white truncate whitespace-nowrap"
          >
            SIES Teacher Evaluation System
          </Link>
        </div>

        <div className="flex items-center gap-3 sm:gap-5 shrink-0">
          {backToDashboard && (
            <Link
              to="/dashboard"
              className="min-h-[44px] px-3 flex items-center text-sm font-medium text-slate-200 hover:text-white hover:underline whitespace-nowrap"
            >
              Dashboard
            </Link>
          )}
          {student && (
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap">
              <span className="font-medium text-white">{student.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{student.rollNumber}</span>
            </div>
          )}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] px-3.5 py-2 border border-slate-600 text-sm font-medium text-white hover:bg-[#1A2B45] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              aria-label="Sign out of student portal"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
