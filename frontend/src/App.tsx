import type { ReactNode } from "react";
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import { AppLayout } from "./components/layout/AppLayout";
import { AuthLoadingScreen } from "./components/layout/AuthLoadingScreen";
import { ThemeSync } from "./components/layout/ThemeSync";
import { ToastProvider } from "./components/ui/ToastProvider";
import { AuthProvider } from "./features/auth/AuthProvider";
import { I18nProvider } from "./features/i18n/I18nContext";
import { useAuth } from "./features/auth/AuthContext";
import LoginPage from "./features/auth/LoginPage";
import RegisterPage from "./features/auth/RegisterPage";
import DailyTasksPage from "./features/tasks/DailyTasksPage";
import GoalDetailPage from "./features/goals/GoalDetailPage";
import GoalsPage from "./features/goals/GoalsPage";
import LandingPage from "./features/landing/LandingPage";
import MonthlyTasksPage from "./features/tasks/MonthlyTasksPage";
import RoadmapPage from "./features/roadmap/RoadmapPage";
import SettingsPage from "./features/settings/SettingsPage";
import TimeTrackingPage from "./features/time-tracking/TimeTrackingPage";
import WeeklyTasksPage from "./features/tasks/WeeklyTasksPage";

function HomeRoute() {
  const { status } = useAuth();

  if (status === "loading") {
    return <AuthLoadingScreen />;
  }

  if (status !== "authenticated") {
    return <LandingPage />;
  }

  // Goals are the first page of the planning workflow.
  return <Navigate to="/goals" replace />;
}

function ProtectedLayout() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthLoadingScreen />;
  }

  if (status !== "authenticated") {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return (
    <>
      <ThemeSync />
      <AppLayout>
        <Outlet />
      </AppLayout>
    </>
  );
}

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === "loading") {
    return <AuthLoadingScreen />;
  }

  if (status === "authenticated") {
    return <Navigate to="/goals" replace />;
  }

  return <>{children}</>;
}

function LegacyTasksRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/daily-tasks${search}`} replace />;
}

function LegacyCalendarRedirect() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set("view", "calendar");
  return <Navigate to={`/daily-tasks?${params.toString()}`} replace />;
}

function LegacyRecurringRedirect() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set("view", "recurring");
  return <Navigate to={`/daily-tasks?${params.toString()}`} replace />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <I18nProvider>
          <Routes>
            <Route path="/" element={<HomeRoute />} />
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicOnlyRoute>
                  <RegisterPage />
                </PublicOnlyRoute>
              }
            />

            <Route element={<ProtectedLayout />}>
              <Route path="/goals" element={<GoalsPage />} />
              <Route path="/goals/:id" element={<GoalDetailPage />} />
              <Route path="/daily-tasks" element={<DailyTasksPage />} />
              <Route path="/weekly-tasks" element={<WeeklyTasksPage />} />
              <Route path="/monthly-tasks" element={<MonthlyTasksPage />} />
              <Route path="/time-tracking" element={<TimeTrackingPage />} />
              <Route path="/roadmap" element={<RoadmapPage />} />
              <Route path="/settings" element={<SettingsPage />} />

              {/* Legacy routes remain reachable for bookmarks and old links. */}
              <Route path="/tasks" element={<LegacyTasksRedirect />} />
              <Route path="/calendar" element={<LegacyCalendarRedirect />} />
              <Route
                path="/recurring-tasks"
                element={<LegacyRecurringRedirect />}
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </I18nProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
