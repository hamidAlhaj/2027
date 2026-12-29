import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import {
  CalendarDays,
  LayoutDashboard,
  Target,
  CheckSquare,
  Clock3,
  Map,
} from "lucide-react";

import DashboardPage from "./features/dashboard/DashboardPage";

const navigation = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/time-tracking", label: "Time Tracking", icon: Clock3 },
  { to: "/roadmap", label: "Roadmap", icon: Map },
];

function AppLayout() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white p-6 md:block">
        <h1 className="text-2xl font-bold tracking-tight">2027</h1>
        <p className="mt-1 text-sm text-slate-500">Personal Planner</p>

        <nav className="mt-10 space-y-2">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="min-h-screen md:ml-64">
        <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 md:hidden">
              <span className="text-xl font-bold tracking-tight">2027</span>
              <span className="text-sm text-slate-500">Personal Planner</span>
            </div>
            <p className="hidden text-sm text-slate-500 md:block">
              Personal Productivity Planner
            </p>
          </div>

          <nav
            className="mt-3 flex gap-2 overflow-x-auto pb-1 md:hidden"
            aria-label="Primary mobile navigation"
          >
            {navigation.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? "bg-slate-900 text-white"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`
                }
              >
                <Icon size={16} />
                {label}
              </NavLink>
            ))}
          </nav>
        </header>

        <div className="p-4 sm:p-6">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            {navigation
              .filter(({ to }) => to !== "/")
              .map(({ to, label }) => (
                <Route
                  key={to}
                  path={to}
                  element={
                    <section>
                      <h2 className="text-2xl font-semibold">{label}</h2>
                      <p className="mt-2 text-slate-500">
                        This section will be implemented in a later phase.
                      </p>
                    </section>
                  }
                />
              ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return <AppLayout />;
}
