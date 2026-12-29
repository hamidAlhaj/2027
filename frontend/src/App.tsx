import { Navigate, Route, Routes } from "react-router-dom";

import { AppLayout } from "./components/layout/AppLayout";
import { ThemeSync } from "./components/layout/ThemeSync";
import { ToastProvider } from "./components/ui/ToastProvider";
import CalendarPage from "./features/calendar/CalendarPage";
import DashboardPage from "./features/dashboard/DashboardPage";
import GoalDetailPage from "./features/goals/GoalDetailPage";
import GoalsPage from "./features/goals/GoalsPage";
import RecurringTasksPage from "./features/recurring-tasks/RecurringTasksPage";
import RoadmapPage from "./features/roadmap/RoadmapPage";
import SettingsPage from "./features/settings/SettingsPage";
import TasksPage from "./features/tasks/TasksPage";
import TimeTrackingPage from "./features/time-tracking/TimeTrackingPage";

export default function App() {
  return (
    <ToastProvider>
      <ThemeSync />
      <AppLayout>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/goals/:id" element={<GoalDetailPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/time-tracking" element={<TimeTrackingPage />} />
          <Route path="/recurring-tasks" element={<RecurringTasksPage />} />
          <Route path="/roadmap" element={<RoadmapPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppLayout>
    </ToastProvider>
  );
}
