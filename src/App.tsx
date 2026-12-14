import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { RegisterPage } from './pages/RegisterPage';
import { LoginPage } from './pages/LoginPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { ResumeUploadPage } from './pages/ResumeUploadPage';
import { ResumeAnalysisPage } from './pages/ResumeAnalysisPage';
import { InterviewConfigurePage } from './pages/InterviewConfigurePage';
import { DeviceCheckPage } from './pages/DeviceCheckPage';
import { InterviewRoomPage } from './pages/InterviewRoomPage';
import { InterviewSummaryPage } from './pages/InterviewSummaryPage';
import { DetailedAnalysisPage } from './pages/DetailedAnalysisPage';
import { RoadmapPage } from './pages/RoadmapPage';
import { InterviewHistoryPage } from './pages/InterviewHistoryPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <Loader2 className="w-7 h-7 text-indigo-600 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Routes (Screens 1-4) */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            {/* Protected Application Routes (Screens 5-15) */}
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <DashboardPage />
                </RequireAuth>
              }
            />
            <Route
              path="/resume/upload"
              element={
                <RequireAuth>
                  <ResumeUploadPage />
                </RequireAuth>
              }
            />
            <Route
              path="/resume/analysis"
              element={
                <RequireAuth>
                  <ResumeAnalysisPage />
                </RequireAuth>
              }
            />
            <Route
              path="/resume/analysis/:resumeId"
              element={
                <RequireAuth>
                  <ResumeAnalysisPage />
                </RequireAuth>
              }
            />
            <Route
              path="/interview/configure"
              element={
                <RequireAuth>
                  <InterviewConfigurePage />
                </RequireAuth>
              }
            />
            <Route
              path="/interview/device-check"
              element={
                <RequireAuth>
                  <DeviceCheckPage />
                </RequireAuth>
              }
            />
            <Route
              path="/interview/room"
              element={
                <RequireAuth>
                  <InterviewRoomPage />
                </RequireAuth>
              }
            />
            <Route
              path="/interview/summary/:interviewId"
              element={
                <RequireAuth>
                  <InterviewSummaryPage />
                </RequireAuth>
              }
            />
            <Route
              path="/interview/analysis/:interviewId"
              element={
                <RequireAuth>
                  <DetailedAnalysisPage />
                </RequireAuth>
              }
            />
            <Route
              path="/roadmap"
              element={
                <RequireAuth>
                  <RoadmapPage />
                </RequireAuth>
              }
            />
            <Route
              path="/history"
              element={
                <RequireAuth>
                  <InterviewHistoryPage />
                </RequireAuth>
              }
            />
            <Route
              path="/profile"
              element={
                <RequireAuth>
                  <ProfileSettingsPage />
                </RequireAuth>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
