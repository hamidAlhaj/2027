import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import arabicLocale from "@fullcalendar/core/locales/ar";
import type {
  DateSelectArg,
  DatesSetArg,
  EventChangeArg,
  EventClickArg,
  EventInput,
} from "@fullcalendar/core";
import type { DateClickArg } from "@fullcalendar/interaction";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { format } from "date-fns";
import { CalendarPlus, Pencil, Trash2 } from "lucide-react";

import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import {
  ScheduleStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from "../../components/ui/EntityBadges";
import { Modal } from "../../components/ui/Modal";
import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import {
  formatDateOnly,
  formatTimeRange,
  fromDateInputValue,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { getCalendarEvents } from "../../services/api/calendar";
import {
  invalidateMilestoneRelated,
  invalidateScheduleRelated,
  invalidateTaskRelated,
} from "../../services/api/invalidation";
import { updateMilestone } from "../../services/api/milestones";
import { queryKeys } from "../../services/api/queryKeys";
import {
  deleteSchedule,
  getSchedule,
  getSchedules,
  updateSchedule,
} from "../../services/api/schedules";
import { getTasks, updateTask } from "../../services/api/tasks";
import type {
  CalendarEvent,
  Schedule,
  Task,
} from "../../types/api";
import type { TaskOption } from "../time-tracking/TimeEntryFormDialog";
import { ScheduleFormDialog } from "./ScheduleFormDialog";

const CALENDAR_PLUGINS = [
  dayGridPlugin,
  timeGridPlugin,
  interactionPlugin,
  listPlugin,
];

function flattenTaskOptions(tasks: Task[]): TaskOption[] {
  const options: TaskOption[] = [];
  for (const task of tasks) {
    options.push({ id: task.id, title: task.title });
    for (const subtask of task.subtasks ?? []) {
      options.push({ id: subtask.id, title: `↳ ${subtask.title}` });
    }
  }
  return options;
}

function findTaskById(tasks: Task[], id: string): Task | null {
  for (const task of tasks) {
    if (task.id === id) return task;
    if (task.subtasks) {
      const subtask = findTaskById(task.subtasks, id);
      if (subtask) return subtask;
    }
  }
  return null;
}

function rawEventId(id: string, type: CalendarEvent["type"]): string | null {
  const prefix = `${type}-`;
  return id.startsWith(prefix) ? id.slice(prefix.length) : null;
}

function dateAtLocalTime(date: Date, hours: number, minutes = 0): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hours,
    minutes,
    0,
    0,
  );
}

function scheduleBlockRange(baseDate: Date): { start: Date; end: Date } {
  const start = dateAtLocalTime(baseDate, 9);
  const end = dateAtLocalTime(baseDate, 10);
  return { start, end };
}

export default function CalendarPage({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { t, isRTL, language } = useI18n();
  const isMobile = useMediaQuery("(max-width: 767px)");
  const calendarRef = useRef<FullCalendar>(null);

  const [range, setRange] = useState<{ from: string; to: string } | null>(null);

  const [scheduleFormOpen, setScheduleFormOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [defaultStart, setDefaultStart] = useState<Date | null>(null);
  const [defaultEnd, setDefaultEnd] = useState<Date | null>(null);

  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(
    null,
  );
  const [editDetailPending, setEditDetailPending] = useState(false);
  const [deletingSchedule, setDeletingSchedule] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const calendarQuery = useQuery({
    queryKey: range
      ? queryKeys.calendarRange(range.from, range.to)
      : (["calendar", "pending"] as const),
    queryFn: () => getCalendarEvents(range!.from, range!.to),
    enabled: Boolean(range),
    placeholderData: keepPreviousData,
  });

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks,
    queryFn: () => getTasks(),
  });

  const schedulesQuery = useQuery({
    queryKey: queryKeys.schedules,
    queryFn: () => getSchedules(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteSchedule(id),
    onSuccess: async () => {
      await invalidateScheduleRelated(queryClient);
      notify(t("Schedule deleted."));
      setDeletingSchedule(null);
      setDeleteError(null);
    },
    onError: (error) => setDeleteError(getApiErrorMessage(error)),
  });

  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const taskOptions = useMemo(() => flattenTaskOptions(tasks), [tasks]);
  const calendarEvents = useMemo(
    () => calendarQuery.data ?? [],
    [calendarQuery.data],
  );

  const fcEvents: EventInput[] = useMemo(
    () =>
      calendarEvents.map((event) => {
        const classNames = [`event-${event.type}`];

        if (event.type === "task") {
          if (event.priority === "URGENT") classNames.push("event-urgent");
          if (event.status === "DONE") classNames.push("event-done");
          if (event.status === "CANCELLED") classNames.push("event-cancelled");
        }

        if (event.type === "milestone" && event.isCompleted) {
          classNames.push("event-completed");
        }

        if (event.type === "schedule") {
          if (event.status === "COMPLETED") classNames.push("event-completed");
          if (event.status === "CANCELLED") classNames.push("event-cancelled");
        }

        return {
          id: event.id,
          title: event.title,
          start: event.start,
          ...(event.end ? { end: event.end } : {}),
          allDay: event.allDay,
          startEditable: true,
          durationEditable: event.type === "schedule",
          classNames,
          extendedProps: {
            type: event.type,
            status: event.status,
            priority: event.priority,
            taskId: event.taskId,
            isCompleted: event.isCompleted,
            goalId: event.goalId,
          },
        };
      }),
    [calendarEvents],
  );

  const handleDatesSet = (info: DatesSetArg) => {
    const from = format(info.start, "yyyy-MM-dd");
    const to = format(info.end, "yyyy-MM-dd");

    setRange((previous) =>
      previous && previous.from === from && previous.to === to
        ? previous
        : { from, to },
    );
  };

  const openCreateSchedule = (start: Date, end: Date) => {
    setEditingSchedule(null);
    setDefaultStart(start);
    setDefaultEnd(end);
    setScheduleFormOpen(true);
  };

  const handleSelect = (info: DateSelectArg) => {
    info.view.calendar.unselect();

    if (info.allDay) {
      const { start, end } = scheduleBlockRange(info.start);
      openCreateSchedule(start, end);
    } else {
      openCreateSchedule(info.start, info.end);
    }
  };

  const handleDateClick = (info: DateClickArg) => {
    if (info.allDay) {
      const { start, end } = scheduleBlockRange(info.date);
      openCreateSchedule(start, end);
    } else {
      const start = info.date;
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      openCreateSchedule(start, end);
    }
  };

  const handleOpenDefaultSchedule = () => {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() + 1);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    openCreateSchedule(start, end);
  };

  const handleEventClick = (info: EventClickArg) => {
    const eventId = info.event.id;
    const original = calendarEvents.find((event) => event.id === eventId);
    const props = info.event.extendedProps as {
      type?: CalendarEvent["type"];
      status?: CalendarEvent["status"];
      priority?: CalendarEvent["priority"];
      taskId?: string | null;
      isCompleted?: boolean;
      goalId?: string;
    };

    if (original) {
      setSelectedEvent(original);
      return;
    }

    const type = props.type;
    if (!type || !info.event.start) return;

    setSelectedEvent({
      id: eventId,
      title: info.event.title,
      start:
        type === "schedule"
          ? info.event.start.toISOString()
          : format(info.event.start, "yyyy-MM-dd"),
      ...(info.event.end ? { end: info.event.end.toISOString() } : {}),
      allDay: info.event.allDay,
      type,
      status: props.status,
      priority: props.priority,
      taskId: props.taskId,
      isCompleted: props.isCompleted,
      goalId: props.goalId,
    });
  };

  const handleEventChange = async (info: EventChangeArg) => {
    const props = info.event.extendedProps as {
      type?: CalendarEvent["type"];
    };
    const original = calendarEvents.find(
      (event) => event.id === info.event.id,
    );
    const type = props.type ?? original?.type;

    if (!type) {
      info.revert();
      return;
    }

    const rawId = rawEventId(info.event.id, type);

    if (!rawId) {
      info.revert();
      notify(t("This event cannot be matched to a saved record."), "error");
      return;
    }

    try {
      if (type === "schedule") {
        const start = info.event.start;
        if (!start) throw new Error(t("Missing schedule start time."));
        const end =
          info.event.end ?? new Date(start.getTime() + 60 * 60 * 1000);
        if (end.getTime() <= start.getTime()) {
          throw new Error(t("End time must be after start time."));
        }

        await updateSchedule(rawId, {
          startAt: start.toISOString(),
          endAt: end.toISOString(),
        });
        await invalidateScheduleRelated(queryClient);
        notify(t("Schedule time updated."));
      } else if (type === "task") {
        const start = info.event.start;
        if (!start) throw new Error(t("Missing task due date."));

        await updateTask(rawId, {
          dueDate: fromDateInputValue(format(start, "yyyy-MM-dd")),
        });
        await invalidateTaskRelated(queryClient);
        notify(t("Task due date updated."));
      } else {
        const start = info.event.start;
        if (!start) throw new Error(t("Missing milestone due date."));

        await updateMilestone(rawId, {
          dueDate: fromDateInputValue(format(start, "yyyy-MM-dd")),
        });
        await invalidateMilestoneRelated(queryClient);
        notify(t("Milestone due date updated."));
      }

      await queryClient.invalidateQueries({ queryKey: queryKeys.calendar });
    } catch (error) {
      info.revert();
      notify(getApiErrorMessage(error), "error");
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendar });
    }
  };

  const openEditScheduleFromDetail = async () => {
    if (!selectedEvent || selectedEvent.type !== "schedule") return;
    const rawId = rawEventId(selectedEvent.id, "schedule");
    if (!rawId) return;

    setEditDetailPending(true);
    try {
      const schedule =
        schedulesQuery.data?.find((item) => item.id === rawId) ??
        (await getSchedule(rawId));
      setEditingSchedule(schedule);
      setDefaultStart(null);
      setDefaultEnd(null);
      setSelectedEvent(null);
      setScheduleFormOpen(true);
    } catch (error) {
      notify(getApiErrorMessage(error), "error");
    } finally {
      setEditDetailPending(false);
    }
  };

  const selectedRawId = selectedEvent
    ? rawEventId(selectedEvent.id, selectedEvent.type)
    : null;

  const selectedScheduleRecord =
    selectedEvent?.type === "schedule" && selectedRawId
      ? schedulesQuery.data?.find((item) => item.id === selectedRawId) ?? null
      : null;

  const selectedTask =
    selectedEvent?.type === "task" && selectedRawId
      ? findTaskById(tasks, selectedRawId)
      : null;

  const selectedEventTaskTitle =
    selectedEvent?.type === "schedule" && selectedEvent.taskId
      ? findTaskById(tasks, selectedEvent.taskId)?.title ?? null
      : null;

  const detailTargetPath =
    selectedEvent?.type === "task"
      ? selectedTask?.goalId
        ? `/tasks?goalId=${selectedTask.goalId}`
        : "/tasks"
      : selectedEvent?.type === "milestone" && selectedEvent.goalId
        ? `/goals/${selectedEvent.goalId}`
        : "/goals";

  return (
    <div className="space-y-6">
      {embedded ? (
        <div className="flex justify-end">
          <Button onClick={handleOpenDefaultSchedule}>
            <CalendarPlus size={16} />
            {t("Add schedule")}
          </Button>
        </div>
      ) : (
        <PageHeader
          title={t("Calendar")}
          description={t("Plan time blocks, track task and milestone due dates, and reschedule by dragging. All changes persist to the API.")}
          actions={
            <Button onClick={handleOpenDefaultSchedule}>
              <CalendarPlus size={16} />
              {t("Add schedule")}
            </Button>
          }
        />
      )}

      <section
        aria-label={t("Calendar legend and instructions")}
        className="rounded-xl border border-border bg-surface p-4 shadow-sm"
      >
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-text-secondary">
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-brand" />
            {t("Schedule block")}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-info" />
            {t("Task due date")}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-crimson" />
            {t("Urgent task")}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-warning" />
            {t("Milestone")}
          </li>
          <li className="inline-flex items-center gap-1.5 text-text-muted">
            <span className="h-2.5 w-2.5 rounded-sm border border-border-strong bg-surface-muted" />
            {t("Completed or cancelled")}
          </li>
        </ul>
        <p className="mt-2 text-xs text-text-muted">
          {t("Select or click a time slot to add a schedule. Drag schedules, task due dates or milestones to reschedule; drag a schedule’s edge to resize it. Times use your local timezone; all-day due dates are date-only and never shift a day.")}
        </p>
      </section>

      {calendarQuery.isError ? (
        <ErrorState
          title={t("Unable to load calendar events")}
          message={getApiErrorMessage(calendarQuery.error)}
          onRetry={() => void calendarQuery.refetch()}
          isRetrying={calendarQuery.isFetching}
        />
      ) : null}

      {range && calendarQuery.isPending ? (
        <p role="status" className="text-sm text-text-secondary">
          {t("Loading calendar events...")}
        </p>
      ) : null}

      <section
        aria-label={t("Calendar")}
        className="rounded-xl border border-border bg-surface p-2 shadow-sm sm:p-4"
      >
        <FullCalendar
          ref={calendarRef}
          key={isMobile ? "mobile" : "desktop"}
          plugins={CALENDAR_PLUGINS}
          locales={[arabicLocale]}
          locale={language}
          initialView={isMobile ? "listWeek" : "dayGridMonth"}
          headerToolbar={
            isMobile
              ? {
                  left: "prev,next today",
                  center: "title",
                  right: "listWeek,listDay",
                }
              : {
                  left: "prev,next today",
                  center: "title",
                  right: "dayGridMonth,timeGridWeek,timeGridDay",
                }
          }
          firstDay={0}
          direction={isRTL ? "rtl" : "ltr"}
          buttonText={{
            today: t("Today"),
            month: t("Month"),
            week: t("Week"),
            day: t("Day"),
            list: t("List"),
          }}
          editable
          selectable
          selectMirror
          dayMaxEvents={3}
          nowIndicator
          slotDuration="00:30:00"
          scrollTime="08:00:00"
          height="auto"
          events={fcEvents}
          datesSet={handleDatesSet}
          select={handleSelect}
          dateClick={handleDateClick}
          eventClick={handleEventClick}
          eventChange={(info) => void handleEventChange(info)}
          eventDidMount={(info) => {
            info.el.setAttribute("title", info.event.title);
          }}
        />
      </section>

      <ScheduleFormDialog
        open={scheduleFormOpen}
        onClose={() => {
          setScheduleFormOpen(false);
          setEditingSchedule(null);
          setDefaultStart(null);
          setDefaultEnd(null);
        }}
        schedule={editingSchedule}
        defaultStart={defaultStart}
        defaultEnd={defaultEnd}
        taskOptions={taskOptions}
      />

      <Modal
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.title ?? t("Event details")}
        description={
          selectedEvent
            ? selectedEvent.type === "schedule"
              ? t("Schedule block (planned time)")
              : selectedEvent.type === "task"
                ? t("Task due date (all-day)")
                : t("Milestone due date (all-day)")
            : undefined
        }
        size="sm"
        footer={
          selectedEvent ? (
            selectedEvent.type === "schedule" ? (
              <>
                <Button
                  variant="dangerGhost"
                  onClick={() => {
                    if (!selectedEvent || !selectedRawId) return;
                    setDeletingSchedule({
                      id: selectedRawId,
                      title: selectedEvent.title,
                    });
                    setSelectedEvent(null);
                  }}
                >
                  <Trash2 size={15} />
                  {t("Delete")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setSelectedEvent(null)}
                >
                  {t("Close")}
                </Button>
                <Button
                  onClick={() => void openEditScheduleFromDetail()}
                  loading={editDetailPending}
                >
                  {!editDetailPending ? <Pencil size={15} /> : null}
                  {t("Edit schedule")}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="secondary"
                  onClick={() => setSelectedEvent(null)}
                >
                  {t("Close")}
                </Button>
                <Button
                  onClick={() => {
                    setSelectedEvent(null);
                    navigate(detailTargetPath);
                  }}
                >
                  {selectedEvent.type === "task"
                    ? t("Open in tasks")
                    : t("Open goal")}
                </Button>
              </>
            )
          ) : null
        }
      >
        {selectedEvent ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={
                  selectedEvent.type === "schedule"
                    ? "brand"
                    : selectedEvent.type === "task"
                      ? selectedEvent.priority === "URGENT"
                        ? "danger"
                        : "info"
                      : "warning"
                }
              >
                {selectedEvent.type === "schedule"
                  ? t("Schedule")
                  : selectedEvent.type === "task"
                    ? t("Task")
                    : t("Milestone")}
              </Badge>

              {selectedEvent.type === "schedule" && selectedEvent.status ? (
                <ScheduleStatusBadge
                  status={selectedEvent.status as Parameters<
                    typeof ScheduleStatusBadge
                  >[0]["status"]}
                />
              ) : null}
              {selectedEvent.type === "task" && selectedEvent.status ? (
                <TaskStatusBadge
                  status={selectedEvent.status as Parameters<
                    typeof TaskStatusBadge
                  >[0]["status"]}
                />
              ) : null}
              {selectedEvent.type === "task" && selectedEvent.priority ? (
                <TaskPriorityBadge priority={selectedEvent.priority} />
              ) : null}
              {selectedEvent.type === "milestone" ? (
                <Badge tone={selectedEvent.isCompleted ? "success" : "neutral"}>
                  {selectedEvent.isCompleted ? t("Completed") : t("Not completed")}
                </Badge>
              ) : null}
            </div>

            <dl className="space-y-2">
              <div className="flex justify-between gap-3">
                <dt className="text-text-muted">
                  {selectedEvent.type === "schedule" ? t("Time") : t("Due date")}
                </dt>
                <dd className="text-right font-medium text-text-primary">
                  {selectedEvent.type === "schedule" && selectedEvent.end
                    ? formatTimeRange(selectedEvent.start, selectedEvent.end)
                    : formatDateOnly(
                        selectedEvent.start,
                        selectedEvent.start,
                      )}
                </dd>
              </div>

              {selectedEvent.type === "schedule" ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-text-muted">{t("Linked task")}</dt>
                  <dd className="text-right font-medium text-text-primary">
                    {selectedEventTaskTitle ??
                      (selectedEvent.taskId ? t("Linked task") : t("None"))}
                  </dd>
                </div>
              ) : null}

              {selectedScheduleRecord?.description ? (
                <div>
                  <dt className="text-text-muted">{t("Description")}</dt>
                  <dd className="mt-1 whitespace-pre-line break-words text-text-secondary">
                    {selectedScheduleRecord.description}
                  </dd>
                </div>
              ) : null}

              {selectedTask ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-text-muted">{t("Goal")}</dt>
                  <dd className="text-right font-medium text-text-primary">
                    {selectedTask.goal?.title ?? t("No goal")}
                  </dd>
                </div>
              ) : null}
            </dl>

            {selectedEvent.type !== "schedule" ? (
              <p className="text-xs text-text-muted">
                {t("Drag this all-day event to another day to update its due date.")}
              </p>
            ) : (
              <p className="text-xs text-text-muted">
                {t("Drag the block or its edge on the calendar to change its time.")}
              </p>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingSchedule)}
        onClose={() => {
          setDeletingSchedule(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (deletingSchedule) deleteMutation.mutate(deletingSchedule.id);
        }}
        title={t("Delete schedule")}
        description={
          deletingSchedule
            ? `Delete the schedule "${deletingSchedule.title}"? This removes only the planned time block; linked tasks and tracked time entries are kept.`
            : ""
        }
        confirmLabel={t("Delete schedule")}
        isPending={deleteMutation.isPending}
        error={deleteError}
      />
    </div>
  );
}
