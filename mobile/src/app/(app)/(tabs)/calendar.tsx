import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useI18n } from "../../../features/i18n/I18nContext";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer, ScreenHeader } from "../../../components/layout/Screen";
import {
  ScheduleStatusBadge,
  SimplePill,
  TaskStatusBadge,
} from "../../../components/ui/Badges";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { IconButton } from "../../../components/ui/IconButton";
import { ErrorView, LoadingView } from "../../../components/ui/States";
import { TextField } from "../../../components/ui/TextField";
import {
  combineLocalDateTime,
  formatTime,
  parseDateOnly,
  toDateInput,
} from "../../../lib/dates";
import { getApiErrorMessage } from "../../../services/api/client";
import { getCalendarEvents } from "../../../services/api/calendar";
import { queryKeys } from "../../../services/api/queryKeys";
import { createSchedule } from "../../../services/api/schedules";
import { useAppTheme } from "../../../theme/ThemeContext";
import type {
  CalendarEvent,
  ScheduleStatus,
  TaskStatus,
} from "../../../types/api";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ARABIC_MONTHS = [
  "كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران",
  "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول",
];
const ARABIC_WEEKDAYS = [
  "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت",
];
const ARABIC_WEEKDAYS_SHORT = [
  "أحد", "اثن", "ثلا", "أرب", "خمي", "جمع", "سبت",
];

function formatCalendarMonth(date: Date, language: "ar" | "en") {
  return language === "ar"
    ? `${ARABIC_MONTHS[date.getMonth()]} ${date.getFullYear()}`
    : format(date, "MMMM yyyy");
}

function formatCalendarDate(date: Date, language: "ar" | "en", includeYear = false) {
  if (language === "ar") {
    const weekday = ARABIC_WEEKDAYS[date.getDay()];
    const base = `${weekday}، ${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]}`;
    return includeYear ? `${base} ${date.getFullYear()}` : base;
  }
  return format(date, includeYear ? "EEEE, MMMM d, yyyy" : "EEEE, MMM d");
}

function eventDate(event: CalendarEvent): Date | null {
  if (event.allDay) {
    return parseDateOnly(event.start);
  }

  const date = parseISO(event.start);
  return Number.isNaN(date.getTime()) ? null : date;
}

export default function CalendarScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t, language } = useI18n();
  const queryClient = useQueryClient();

  const today = useMemo(() => new Date(), []);
  const [monthDate, setMonthDate] = useState(() => startOfMonth(today));
  const [selectedDate, setSelectedDate] = useState(() => today);

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleTitle, setScheduleTitle] = useState("");
  const [scheduleDescription, setScheduleDescription] = useState("");
  const [scheduleStart, setScheduleStart] = useState("09:00");
  const [scheduleEnd, setScheduleEnd] = useState("10:00");
  const [scheduleErrors, setScheduleErrors] = useState<Record<string, string>>(
    {},
  );
  const [scheduleFormError, setScheduleFormError] = useState<string | null>(
    null,
  );

  const monthStart = startOfMonth(monthDate);
  const monthEnd = endOfMonth(monthDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const from = format(gridStart, "yyyy-MM-dd");
  const to = format(gridEnd, "yyyy-MM-dd");

  const days = useMemo(
    () => eachDayOfInterval({ start: gridStart, end: gridEnd }),
    [gridStart, gridEnd],
  );

  const eventsQuery = useQuery({
    queryKey: queryKeys.calendar(from, to),
    queryFn: () => getCalendarEvents(from, to),
  });

  const events = eventsQuery.data ?? [];

  const eventsByDay = useMemo(() => {
    const selected: CalendarEvent[] = [];

    for (const event of events) {
      const date = eventDate(event);
      if (date && isSameDay(date, selectedDate)) {
        selected.push(event);
      }
    }

    return selected;
  }, [events, selectedDate]);

  const eventsForDay = (day: Date): CalendarEvent[] =>
    events.filter((event) => {
      const date = eventDate(event);
      return date ? isSameDay(date, day) : false;
    });

  const changeMonth = (offset: number) => {
    const nextMonth =
      offset > 0 ? addMonths(monthDate, offset) : subMonths(monthDate, -offset);
    setMonthDate(startOfMonth(nextMonth));
    setSelectedDate(startOfMonth(nextMonth));
  };

  const goToToday = () => {
    const now = new Date();
    setMonthDate(startOfMonth(now));
    setSelectedDate(now);
  };

  const createScheduleMutation = useMutation({
    mutationFn: createSchedule,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["calendar"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      setScheduleModalOpen(false);
      setScheduleTitle("");
      setScheduleDescription("");
      setScheduleStart("09:00");
      setScheduleEnd("10:00");
      setScheduleErrors({});
      setScheduleFormError(null);
    },
    onError: (mutationError) =>
      setScheduleFormError(getApiErrorMessage(mutationError)),
  });

  const openScheduleModal = () => {
    setScheduleErrors({});
    setScheduleFormError(null);
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = () => {
    const errors: Record<string, string> = {};
    const trimmedTitle = scheduleTitle.trim();
    const dateValue = toDateInput(selectedDate);

    if (trimmedTitle.length < 2) {
      errors.title = t("Title must be at least 2 characters.");
    } else if (trimmedTitle.length > 200) {
      errors.title = t("Title must be 200 characters or fewer.");
    }

    const start = combineLocalDateTime(dateValue, scheduleStart);
    const end = combineLocalDateTime(dateValue, scheduleEnd);

    if (!start) {
      errors.start = t("Use the format HH:mm (24-hour).");
    }

    if (!end) {
      errors.end = t("Use the format HH:mm (24-hour).");
    }

    if (start && end && end.getTime() <= start.getTime()) {
      errors.end = t("End time must be after start time.");
    }

    setScheduleErrors(errors);
    setScheduleFormError(null);
    if (Object.keys(errors).length > 0 || !start || !end) return;

    createScheduleMutation.mutate({
      title: trimmedTitle,
      description: scheduleDescription.trim()
        ? scheduleDescription.trim()
        : null,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
    });
  };

  const handleEventPress = (event: CalendarEvent) => {
    if (event.type === "task" && event.id.startsWith("task-")) {
      router.push(`/tasks/${event.id.slice("task-".length)}`);
    } else if (event.type === "milestone" && event.goalId) {
      router.push(`/goals/${event.goalId}`);
    }
  };

  const renderAgenda = () => {
    if (eventsQuery.isPending) {
      return <LoadingView label={t("Loading calendar...")} />;
    }

    if (eventsQuery.isError) {
      return (
        <ErrorView
          title={t("Unable to load calendar")}
          message={getApiErrorMessage(eventsQuery.error)}
          onRetry={() => void eventsQuery.refetch()}
          isRetrying={eventsQuery.isFetching}
        />
      );
    }

    if (eventsByDay.length === 0) {
      return (
        <Card style={styles.emptyAgenda}>
          <Ionicons
            name="calendar-clear-outline"
            size={26}
            color={colors.textMuted}
          />
          <Text style={[styles.emptyAgendaTitle, { color: colors.textPrimary }]}>
            {t("Nothing scheduled")}
          </Text>
          <Text style={[styles.emptyAgendaText, { color: colors.textSecondary }]}>
            {t("No tasks, milestones or schedules on this day.")}
          </Text>
        </Card>
      );
    }

    return (
      <Card style={styles.agendaCard}>
        {eventsByDay.map((event, index) => {
          const start = event.allDay ? null : parseISO(event.start);
          const end = event.end ? parseISO(event.end) : null;
          const navigable =
            (event.type === "task" && event.id.startsWith("task-")) ||
            (event.type === "milestone" && Boolean(event.goalId));

          return (
            <Pressable
              key={event.id}
              onPress={() => handleEventPress(event)}
              disabled={!navigable}
              accessibilityRole={navigable ? "button" : undefined}
              style={({ pressed }) => [
                styles.agendaRow,
                index > 0 && {
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                },
                pressed && navigable && { backgroundColor: colors.surfaceHover },
              ]}
            >
              <View style={styles.agendaTime}>
                <Text
                  style={[styles.agendaTimeText, { color: colors.textSecondary }]}
                >
                  {event.allDay
                    ? t("All day")
                    : start
                      ? formatTime(event.start)
                      : ""}
                </Text>
                {!event.allDay && end && event.end ? (
                  <Text
                    style={[
                      styles.agendaTimeEnd,
                      { color: colors.textMuted },
                    ]}
                  >
                    {formatTime(event.end)}
                  </Text>
                ) : null}
              </View>

              <View style={styles.agendaText}>
                <Text
                  style={[
                    styles.agendaTitle,
                    {
                      color: colors.textPrimary,
                      textDecorationLine:
                        event.isCompleted ||
                        event.status === "DONE" ||
                        event.status === "CANCELLED"
                          ? "line-through"
                          : "none",
                    },
                  ]}
                  numberOfLines={2}
                >
                  {event.title}
                </Text>
                <View style={styles.agendaBadges}>
                  {event.type === "schedule" && event.status ? (
                    <ScheduleStatusBadge
                      status={event.status as ScheduleStatus}
                    />
                  ) : event.type === "task" && event.status ? (
                    <TaskStatusBadge status={event.status as TaskStatus} />
                  ) : (
                    <SimplePill
                      label={event.isCompleted ? t("Completed") : t("Milestone")}
                      tone={event.isCompleted ? "brand" : "warning"}
                    />
                  )}
                </View>
              </View>

              {navigable ? (
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.textMuted}
                />
              ) : null}
            </Pressable>
          );
        })}
      </Card>
    );
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t("Calendar")}
        subtitle={t("Deadlines, milestones and schedules")}
        right={
          <IconButton
            icon="today-outline"
            accessibilityLabel={t("Go to today")}
            onPress={goToToday}
          />
        }
      />

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.calendarCard}>
          <View style={styles.monthHeader}>
            <IconButton
              icon="chevron-back"
              accessibilityLabel={t("Previous month")}
              onPress={() => changeMonth(-1)}
            />
            <Text style={[styles.monthTitle, { color: colors.textPrimary }]}>
              {formatCalendarMonth(monthDate, language)}
            </Text>
            <IconButton
              icon="chevron-forward"
              accessibilityLabel={t("Next month")}
              onPress={() => changeMonth(1)}
            />
          </View>

          <View style={styles.weekdayRow}>
            {(language === "ar" ? ARABIC_WEEKDAYS_SHORT.slice(1).concat(ARABIC_WEEKDAYS_SHORT[0]) : WEEKDAY_LABELS).map((label) => (
              <Text
                key={label}
                style={[styles.weekdayLabel, { color: colors.textMuted }]}
              >
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.daysGrid}>
            {days.map((day) => {
              const inMonth = isSameMonth(day, monthDate);
              const selected = isSameDay(day, selectedDate);
              const isToday = isSameDay(day, today);
              const dayEvents = eventsForDay(day);
              const hasSchedule = dayEvents.some((e) => e.type === "schedule");
              const hasTask = dayEvents.some((e) => e.type === "task");
              const hasMilestone = dayEvents.some((e) => e.type === "milestone");

              return (
                <Pressable
                  key={day.toISOString()}
                  onPress={() => setSelectedDate(day)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t("Select")} ${formatCalendarDate(day, language, true)}`}
                  accessibilityState={{ selected }}
                  style={styles.dayCell}
                >
                  <View
                    style={[
                      styles.dayNumberWrap,
                      selected && { backgroundColor: colors.brand },
                      !selected &&
                        isToday && {
                          borderWidth: 1,
                          borderColor: colors.brand,
                        },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumber,
                        {
                          color: selected
                            ? colors.onBrand
                            : inMonth
                              ? colors.textPrimary
                              : colors.textMuted,
                          fontWeight: isToday ? "700" : "500",
                        },
                      ]}
                    >
                      {format(day, "d")}
                    </Text>
                  </View>
                  <View style={styles.dotsRow}>
                    {hasSchedule ? (
                      <View
                        style={[styles.dot, { backgroundColor: colors.brand }]}
                      />
                    ) : null}
                    {hasTask ? (
                      <View
                        style={[styles.dot, { backgroundColor: colors.info }]}
                      />
                    ) : null}
                    {hasMilestone ? (
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: colors.warning },
                        ]}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.legend, { borderTopColor: colors.border }]}>
            <View style={styles.legendItem}>
              <View
                style={[styles.dot, { backgroundColor: colors.brand }]}
              />
              <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                {t("Schedule")}
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: colors.info }]} />
              <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                {t("Task due")}
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[styles.dot, { backgroundColor: colors.warning }]}
              />
              <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                {t("Milestone")}
              </Text>
            </View>
          </View>
        </Card>

        <View style={styles.agendaHeader}>
          <View>
            <Text style={[styles.agendaDate, { color: colors.textPrimary }]}>
              {formatCalendarDate(selectedDate, language)}
            </Text>
            <Text style={[styles.agendaCount, { color: colors.textSecondary }]}>
              {eventsByDay.length}{" "}
              {eventsByDay.length === 1 ? t("item") : t("items")}
            </Text>
          </View>
          <Button
            label={t("Add schedule")}
            variant="secondary"
            size="sm"
            fullWidth={false}
            onPress={openScheduleModal}
            icon={<Ionicons name="add" size={16} color={colors.textPrimary} />}
          />
        </View>

        {renderAgenda()}
      </ScrollView>

      <Modal
        visible={scheduleModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!createScheduleMutation.isPending) setScheduleModalOpen(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {t("Add schedule")}
            </Text>
            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
              {formatCalendarDate(selectedDate, language, true)}
            </Text>

            <TextField
              label={t("Title")}
              value={scheduleTitle}
              onChangeText={setScheduleTitle}
              placeholder={t("e.g. Deep work session")}
              maxLength={200}
              error={scheduleErrors.title}
              editable={!createScheduleMutation.isPending}
              required
            />

            <View style={styles.timeRow}>
              <View style={styles.timeField}>
                <TextField
                  label={t("Start (HH:mm)")}
                  value={scheduleStart}
                  onChangeText={setScheduleStart}
                  placeholder="09:00"
                  keyboardType="numbers-and-punctuation"
                  error={scheduleErrors.start}
                  editable={!createScheduleMutation.isPending}
                  required
                />
              </View>
              <View style={styles.timeField}>
                <TextField
                  label={t("End (HH:mm)")}
                  value={scheduleEnd}
                  onChangeText={setScheduleEnd}
                  placeholder="10:00"
                  keyboardType="numbers-and-punctuation"
                  error={scheduleErrors.end}
                  editable={!createScheduleMutation.isPending}
                  required
                />
              </View>
            </View>

            <TextField
              label={t("Description")}
              value={scheduleDescription}
              onChangeText={setScheduleDescription}
              placeholder={t("Optional details")}
              multiline
              editable={!createScheduleMutation.isPending}
            />

            {scheduleFormError ? (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: colors.crimsonSoft,
                    borderColor: colors.crimson,
                  },
                ]}
                accessibilityRole="alert"
              >
                <Text style={[styles.errorText, { color: colors.crimson }]}>
                  {scheduleFormError}
                </Text>
              </View>
            ) : null}

            <View style={styles.modalActions}>
              <Button
                label={t("Cancel")}
                variant="secondary"
                onPress={() => setScheduleModalOpen(false)}
                disabled={createScheduleMutation.isPending}
                style={styles.modalAction}
              />
              <Button
                label={
                  createScheduleMutation.isPending ? t("Saving...") : t("Add")
                }
                onPress={handleSaveSchedule}
                loading={createScheduleMutation.isPending}
                disabled={createScheduleMutation.isPending}
                style={styles.modalAction}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 16,
  },
  calendarCard: {
    gap: 10,
    padding: 12,
  },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  weekdayRow: {
    flexDirection: "row",
    marginTop: 2,
  },
  weekdayLabel: {
    width: "14.2857%",
    textAlign: "center",
    fontSize: 11,
    fontWeight: "700",
  },
  daysGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCell: {
    width: "14.2857%",
    alignItems: "center",
    paddingVertical: 4,
    gap: 3,
  },
  dayNumberWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  dayNumber: {
    fontSize: 13,
  },
  dotsRow: {
    flexDirection: "row",
    gap: 3,
    height: 5,
    alignItems: "center",
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 2,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendText: {
    fontSize: 11,
  },
  agendaHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  agendaDate: {
    fontSize: 16,
    fontWeight: "700",
  },
  agendaCount: {
    marginTop: 2,
    fontSize: 12,
  },
  emptyAgenda: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 6,
  },
  emptyAgendaTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  emptyAgendaText: {
    fontSize: 13,
    textAlign: "center",
  },
  agendaCard: {
    padding: 0,
    overflow: "hidden",
  },
  agendaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  agendaTime: {
    width: 56,
    gap: 1,
  },
  agendaTimeText: {
    fontSize: 12,
    fontWeight: "600",
  },
  agendaTimeEnd: {
    fontSize: 11,
  },
  agendaText: {
    flex: 1,
    gap: 5,
  },
  agendaTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  agendaBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  modalSubtitle: {
    fontSize: 13,
    marginTop: -6,
  },
  timeRow: {
    flexDirection: "row",
    gap: 12,
  },
  timeField: {
    flex: 1,
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "500",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  modalAction: {
    flex: 1,
  },
});
