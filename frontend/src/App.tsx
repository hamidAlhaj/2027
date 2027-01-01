import { lazy, Suspense, type ReactNode } from "react";
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import { AppLayout } from "./components/layout/AppLayout";
import { AuthLoadingScreen } from "./components/layout/AuthLoadingScreen";
import { ServerSync } from "./components/layout/ServerSync";
import { ThemeSync } from "./components/layout/ThemeSync";
import { ToastProvider } from "./components/ui/ToastProvider";
import { AuthProvider } from "./features/auth/AuthProvider";
import { I18nProvider } from "./features/i18n/I18nContext";
import { useAuth } from "./features/auth/AuthContext";

const LoginPage = lazy(() => import("./features/auth/LoginPage"));
const RegisterPage = lazy(() => import("./features/auth/RegisterPage"));
const GoalDetailPage = lazy(() => import("./features/goals/GoalDetailPage"));
const GoalsPage = lazy(() => import("./features/goals/GoalsPage"));
const LandingPage = lazy(() => import("./features/landing/LandingPage"));
const RoadmapPage = lazy(() => import("./features/roadmap/RoadmapPage"));
const SettingsPage = lazy(() => import("./features/settings/SettingsPage"));
const TasksPage = lazy(() => import("./features/tasks/TasksPage"));
const TimeTrackingPage = lazy(
  () => import("./features/time-tracking/TimeTrackingPage"),
);

function RouteSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<AuthLoadingScreen />}>{children}</Suspense>;
}

function HomeRoute() {
  const { status } = useAuth();

  if (status === "loading") {
    return <AuthLoadingScreen />;
  }

  if (status !== "authenticated") {
    return (
      <RouteSuspense>
        <LandingPage />
      </RouteSuspense>
    );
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
      <ServerSync />
      <AppLayout>
        <RouteSuspense>
          <Outlet />
        </RouteSuspense>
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

  return <RouteSuspense>{children}</RouteSuspense>;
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
              <Route
                path="/calendar"
                element={<Navigate to="/tasks/daily?view=calendar" replace />}
              />
              <Route path="/time-tracking" element={<TimeTrackingPage />} />
              <Route
                path="/recurring-tasks"
                element={<Navigate to="/tasks/daily?view=recurring" replace />}
              />
              <Route path="/roadmap" element={<RoadmapPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route
                path="/settings/dashboard"
                element={<Navigate to="/settings" replace />}
              />
            </Route>

            <Route path="*" element={<Navigate to="/goals" replace />} />
          </Routes>
        </I18nProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
