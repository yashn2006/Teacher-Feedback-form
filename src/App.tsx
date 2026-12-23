import React from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StudentLoginPage } from './pages/student/StudentLoginPage';
import { StudentDashboardPage } from './pages/student/StudentDashboardPage';
import { StudentFeedbackPage } from './pages/student/StudentFeedbackPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminLayout } from './components/AdminLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminClassesPage } from './pages/admin/AdminClassesPage';
import { AdminTeachersPage } from './pages/admin/AdminTeachersPage';
import { AdminAssignmentsPage } from './pages/admin/AdminAssignmentsPage';
import { AdminStudentsPage } from './pages/admin/AdminStudentsPage';
import { AdminFormsPage } from './pages/admin/AdminFormsPage';
import { AdminAnalysisPage } from './pages/admin/AdminAnalysisPage';
import { AdminTeacherReportPage } from './pages/admin/AdminTeacherReportPage';
import { TeacherChangePasswordPage } from './pages/teacher/TeacherChangePasswordPage';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />

        {/* Student Portal Routes */}
        <Route path="/login" element={<StudentLoginPage />} />
        <Route path="/dashboard" element={<StudentDashboardPage />} />
        <Route path="/feedback" element={<StudentFeedbackPage />} />

        {/* Admin & HOD Portal Routes */}
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="classes" element={<AdminClassesPage />} />
          <Route path="teachers" element={<AdminTeachersPage />} />
          <Route path="assignments" element={<AdminAssignmentsPage />} />
          <Route path="students" element={<AdminStudentsPage />} />
          <Route path="forms" element={<AdminFormsPage />} />
          <Route path="analysis" element={<AdminAnalysisPage />} />
          <Route path="analysis/teachers/:teacherId" element={<AdminTeacherReportPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>

        <Route path="/teacher" element={<AdminLayout teacherPortal />}>
          <Route index element={<AdminTeacherReportPage />} />
          <Route path="change-password" element={<TeacherChangePasswordPage />} />
          <Route path="*" element={<Navigate to="/teacher" replace />} />
        </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
