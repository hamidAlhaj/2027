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
import CalendarPage from "./features/calendar/CalendarPage";
import DashboardPage from "./features/dashboard/DashboardPage";
import GoalDetailPage from "./features/goals/GoalDetailPage";
import GoalsPage from "./features/goals/GoalsPage";
import LandingPage from "./features/landing/LandingPage";
import RecurringTasksPage from "./features/recurring-tasks/RecurringTasksPage";
import RoadmapPage from "./features/roadmap/RoadmapPage";
import SettingsPage from "./features/settings/SettingsPage";
import TasksPage from "./features/tasks/TasksPage";
import TimeTrackingPage from "./features/time-tracking/TimeTrackingPage";

function HomeRoute() {
  const { status } = useAuth();

  if (status === "loading") {
    return <AuthLoadingScreen />;
  }

  if (status !== "authenticated") {
    return <LandingPage />;
  }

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
            <Route path="/tasks" element={<Navigate to="/tasks/daily" replace />} />
            <Route path="/tasks/daily" element={<TasksPage period="daily" />} />
            <Route path="/tasks/weekly" element={<TasksPage period="weekly" />} />
            <Route path="/tasks/monthly" element={<TasksPage period="monthly" />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/time-tracking" element={<TimeTrackingPage />} />
            <Route path="/recurring-tasks" element={<RecurringTasksPage />} />
            <Route path="/roadmap" element={<RoadmapPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/dashboard" element={<DashboardPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/goals" replace />} />
        </Routes>
        </I18nProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
