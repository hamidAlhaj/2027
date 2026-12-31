import { useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { addDays, format } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";

import {
  TaskPriorityBadge,
} from "../../components/ui/Badges";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import {
  EmptyView,
  ErrorView,
  LoadingView,
} from "../../components/ui/States";
import { TextField } from "../../components/ui/TextField";
import { useI18n } from "../i18n/I18nContext";
import {
  TASK_PRIORITY_OPTIONS,
} from "../../lib/constants";
import {
  formatDateOnly,
  fromDateInputValue,
  isValidDateInputValue,
  parseDateOnly,
  toDateInputValue,
  todayDateOnly,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateRecurringRelated } from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import {
  createRecurringTask,
  deleteRecurringTask,
  generateRecurringTask,
  getRecurringTasks,
  updateRecurringTask,
} from "../../services/api/recurringTasks";
import { useAppTheme } from "../../theme/ThemeContext";
import type {
  RecurrenceFrequency,
  RecurringTask,
  TaskPriority,
} from "../../types/api";

const FREQUENCY_OPTIONS: Array<{ value: RecurrenceFrequency; label: string }> = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
];

const WEEKDAY_OPTIONS = [
  { value: 0, short: "Sun" },
  { value: 1, short: "Mon" },
  { value: 2, short: "Tue" },
  { value: 3, short: "Wed" },
  { value: 4, short: "Thu" },
  { value: 5, short: "Fri" },
  { value: 6, short: "Sat" },
];

function describeRule(
  template: RecurringTask,
  t: (value: string) => string,
): string {
  const unit =
    template.frequency === "DAILY"
      ? "day"
      : template.frequency === "WEEKLY"
        ? "week"
        : "month";
  const base =
    template.interval === 1
      ? `${t("Every")} ${t(unit)}`
      : `${t("Every")} ${template.interval} ${t(`${unit}s`)}`;

  if (template.frequency === "WEEKLY") {
    let days = template.weekdays ?? [];
    if (days.length === 0) {
      const start = parseDateOnly(template.startDate);
      if (start) days = [start.getDay()];
    }
    const labels = [...days]
      .sort((a, b) => a - b)
      .map((day) => {
        const short =
          WEEKDAY_OPTIONS.find((option) => option.value === day)?.short ??
          String(day);
        return t(short);
      })
      .join(", ");
    return labels ? `${base} ${t("on")} ${labels}` : base;
  }

  if (template.frequency === "MONTHLY") {
    const start = parseDateOnly(template.startDate);
    return start
      ? `${base} ${t("on day")} ${start.getDate()} (${t("or the last day of shorter months")})`
      : base;
  }

  return base;
}

function defaultRange(template: RecurringTask): { from: string; to: string } {
  const templateStart = toDateInputValue(template.startDate);
  const templateEnd = toDateInputValue(template.endDate);
  const today = todayDateOnly();

  let from = today > templateStart ? today : templateStart;
  if (templateEnd && from > templateEnd) {
    from = templateStart;
  }

  const startDate = parseDateOnly(from) ?? new Date();
  const thirtyDaysLater = format(addDays(startDate, 30), "yyyy-MM-dd");
  const to =
    templateEnd && templateEnd < thirtyDaysLater ? templateEnd : thirtyDaysLater;

  return { from, to };
}

function RecurringCard({
  template,
  onEdit,
  onDelete,
  onGenerate,
  onToggleActive,
  toggling,
  deleting,
}: {
  template: RecurringTask;
  onEdit: () => void;
  onDelete: () => void;
  onGenerate: () => void;
  onToggleActive: () => void;
  toggling: boolean;
  deleting: boolean;
}) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const occurrenceCount = template._count?.tasks ?? 0;

  return (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.badgeRow}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: template.isActive
                  ? colors.brandSoft
                  : colors.surfaceMuted,
              },
            ]}
          >
            <Text
              style={[
                styles.statusPillText,
                {
                  color: template.isActive
                    ? colors.brand
                    : colors.textSecondary,
                },
              ]}
            >
              {t(template.isActive ? "Active" : "Paused")}
            </Text>
          </View>
          <TaskPriorityBadge priority={template.priority} />
        </View>
        <Text style={[styles.occurrenceCount, { color: colors.textSecondary }]}>
          {occurrenceCount} {t("occurrences")}
        </Text>
      </View>

      <Text style={[styles.title, { color: colors.textPrimary }]}>
        {template.title}
      </Text>
      {template.description ? (
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          {template.description}
        </Text>
      ) : null}

      <View style={[styles.metaBox, { borderTopColor: colors.border }]}>
        <View style={styles.metaRow}>
          <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
            {t("Pattern")}
          </Text>
          <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
            {describeRule(template, t)}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
            {t("Date range")}
          </Text>
          <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
            {formatDateOnly(template.startDate, t("No date"))} -{" "}
            {formatDateOnly(template.endDate, t("No end date"))}
          </Text>
        </View>
      </View>

      <View style={[styles.actions, { borderTopColor: colors.border }]}>
        <Button
          label={t("Generate occurrences")}
          size="sm"
          variant="secondary"
          fullWidth={false}
          disabled={!template.isActive}
          onPress={onGenerate}
          icon={
            <Ionicons name="calendar-outline" size={15} color={colors.textPrimary} />
          }
        />
        <Button
          label={t("Edit")}
          size="sm"
          variant="secondary"
          fullWidth={false}
          onPress={onEdit}
        />
        <Button
          label={t(template.isActive ? "Pause" : "Activate")}
          size="sm"
          variant="secondary"
          fullWidth={false}
          loading={toggling}
          onPress={onToggleActive}
        />
        <Button
          label={t("Delete")}
          size="sm"
          variant="dangerGhost"
          fullWidth={false}
          loading={deleting}
          onPress={onDelete}
          icon={
            <Ionicons name="trash-outline" size={15} color={colors.crimson} />
          }
        />
      </View>

      {!template.isActive ? (
        <Text style={[styles.pausedHint, { color: colors.textMuted }]}>
          {t(
            "Paused templates cannot generate new occurrences. Existing occurrences are kept.",
          )}
        </Text>
      ) : null}
    </Card>
  );
}

export function RecurringTasksView() {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const templatesQuery = useQuery({
    queryKey: queryKeys.recurringTasks,
    queryFn: getRecurringTasks,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<RecurringTask | null>(
    null,
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [frequency, setFrequency] = useState<RecurrenceFrequency>("DAILY");
  const [intervalValue, setIntervalValue] = useState("1");
  const [startDate, setStartDate] = useState(todayDateOnly());
  const [endDate, setEndDate] = useState("");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const [generatingTemplate, setGeneratingTemplate] =
    useState<RecurringTask | null>(null);
  const [generateFrom, setGenerateFrom] = useState("");
  const [generateTo, setGenerateTo] = useState("");
  const [generateError, setGenerateError] = useState<string | null>(null);

  const resetForm = () => {
    setFormOpen(false);
    setEditingTemplate(null);
    setFieldErrors({});
    setFormError(null);
  };

  const openCreate = () => {
    setEditingTemplate(null);
    setTitle("");
    setDescription("");
    setPriority("MEDIUM");
    setFrequency("DAILY");
    setIntervalValue("1");
    setStartDate(todayDateOnly());
    setEndDate("");
    setWeekdays([]);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (template: RecurringTask) => {
    setEditingTemplate(template);
    setTitle(template.title);
    setDescription(template.description ?? "");
    setPriority(template.priority);
    setFrequency(template.frequency);
    setIntervalValue(String(template.interval));
    setStartDate(toDateInputValue(template.startDate));
    setEndDate(toDateInputValue(template.endDate));
    setWeekdays(template.weekdays ?? []);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: (payload: {
      title: string;
      description: string | null | undefined;
      priority: TaskPriority;
      frequency: RecurrenceFrequency;
      interval: number;
      weekdays: number[];
      startDate: string;
      endDate: string | null | undefined;
    }) =>
      editingTemplate
        ? updateRecurringTask(editingTemplate.id, payload)
        : createRecurringTask(payload),
    onSuccess: async () => {
      await invalidateRecurringRelated(queryClient);
      resetForm();
    },
    onError: (error) => setFormError(getApiErrorMessage(error)),
  });

  const toggleMutation = useMutation({
    mutationFn: (template: RecurringTask) =>
      updateRecurringTask(template.id, { isActive: !template.isActive }),
    onSuccess: async () => {
      await invalidateRecurringRelated(queryClient);
    },
    onError: async (error) => {
      Alert.alert(t("Unable to update recurring template"), getApiErrorMessage(error));
      await invalidateRecurringRelated(queryClient);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteRecurringTask(id),
    onSuccess: async () => {
      await invalidateRecurringRelated(queryClient);
    },
    onError: (error) => {
      Alert.alert(t("Unable to delete recurring template"), getApiErrorMessage(error));
    },
  });

  const generateMutation = useMutation({
    mutationFn: ({
      id,
      from,
      to,
    }: {
      id: string;
      from: string;
      to: string;
    }) => generateRecurringTask(id, from, to),
    onSuccess: async (data) => {
      await invalidateRecurringRelated(queryClient);
      setGeneratingTemplate(null);
      setGenerateError(null);
      Alert.alert(
        t("Generate occurrences"),
        data.created > 0
          ? `${t("Generated")} ${data.created} ${t("occurrences")}.`
          : data.message
            ? t(data.message)
            : t("No new occurrences were created."),
      );
    },
    onError: (error) => setGenerateError(getApiErrorMessage(error)),
  });

  const templates = templatesQuery.data ?? [];
  const activeCount = useMemo(
    () => templates.filter((template) => template.isActive).length,
    [templates],
  );

  const openGenerate = (template: RecurringTask) => {
    const range = defaultRange(template);
    setGeneratingTemplate(template);
    setGenerateFrom(range.from);
    setGenerateTo(range.to);
    setGenerateError(null);
  };

  const toggleWeekday = (day: number) => {
    setWeekdays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b),
    );
  };

  const handleSave = () => {
    const errors: Record<string, string> = {};
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (trimmedTitle.length < 2) {
      errors.title = t("Title must be at least 2 characters.");
    } else if (trimmedTitle.length > 200) {
      errors.title = t("Title must be 200 characters or fewer.");
    }
    if (trimmedDescription.length > 5000) {
      errors.description = t("Description must be 5000 characters or fewer.");
    }

    const parsedInterval = Number(intervalValue.trim());
    if (
      !/^\d+$/.test(intervalValue.trim()) ||
      !Number.isInteger(parsedInterval) ||
      parsedInterval < 1 ||
      parsedInterval > 365
    ) {
      errors.interval = t("Interval must be a whole number from 1 to 365.");
    }

    const startValue = startDate.trim();
    const endValue = endDate.trim();
    if (!startValue) {
      errors.startDate = t("Start date is required.");
    } else if (!isValidDateInputValue(startValue)) {
      errors.startDate = t("Use a valid date in YYYY-MM-DD format.");
    }
    if (endValue && !isValidDateInputValue(endValue)) {
      errors.endDate = t("Use a valid date in YYYY-MM-DD format.");
    } else if (startValue && endValue && endValue < startValue) {
      errors.endDate = t("End date must be on or after the start date.");
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const startIso = fromDateInputValue(startValue);
    const endIso = endValue ? fromDateInputValue(endValue) : null;
    if (!startIso) return;

    setFormError(null);
    saveMutation.mutate({
      title: trimmedTitle,
      description: trimmedDescription
        ? trimmedDescription
        : editingTemplate
          ? null
          : undefined,
      priority,
      frequency,
      interval: parsedInterval,
      weekdays: frequency === "WEEKLY" ? [...weekdays].sort((a, b) => a - b) : [],
      startDate: startIso,
      endDate: editingTemplate ? endIso : (endIso ?? undefined),
    });
  };

  const handleGenerate = () => {
    if (!generatingTemplate) return;
    const from = generateFrom.trim();
    const to = generateTo.trim();

    if (!from || !isValidDateInputValue(from)) {
      setGenerateError(t("Use a valid date in YYYY-MM-DD format."));
      return;
    }
    if (!to || !isValidDateInputValue(to)) {
      setGenerateError(t("Use a valid date in YYYY-MM-DD format."));
      return;
    }
    if (from > to) {
      setGenerateError(t("End date must be on or after the start date."));
      return;
    }
    if (to > format(addDays(parseDateOnly(from) ?? new Date(), 365), "yyyy-MM-dd")) {
      setGenerateError(t("Generate a maximum of 366 days per request."));
      return;
    }

    setGenerateError(null);
    generateMutation.mutate({
      id: generatingTemplate.id,
      from: format(addDays(parseDateOnly(from) ?? new Date(), 0), "yyyy-MM-dd"),
      to,
    });
  };

  const confirmDelete = (template: RecurringTask) => {
    Alert.alert(
      t("Delete recurring template"),
      `${t("Delete")} "${template.title}"? ${t(
        "Its generated tasks will be kept as independent tasks, but will no longer be linked to this template. This action cannot be undone.",
      )}`,
      [
        { text: t("Cancel"), style: "cancel" },
        {
          text: t("Delete template"),
          style: "destructive",
          onPress: () => deleteMutation.mutate(template.id),
        },
      ],
    );
  };

  if (templatesQuery.isPending) {
    return <LoadingView label="Loading recurring templates..." />;
  }

  if (templatesQuery.isError) {
    return (
      <View style={styles.stateWrap}>
        <ErrorView
          title={t("Unable to load recurring templates")}
          message={getApiErrorMessage(templatesQuery.error)}
          onRetry={() => void templatesQuery.refetch()}
          isRetrying={templatesQuery.isFetching}
        />
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={templatesQuery.isFetching && !templatesQuery.isPending}
            onRefresh={() => void templatesQuery.refetch()}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        <View style={styles.topRow}>
          {templates.length > 0 ? (
            <Text style={[styles.summary, { color: colors.textMuted }]}>
              {templates.length} {t("templates")} - {activeCount} {t("active")}
            </Text>
          ) : (
            <View />
          )}
          <Button
            label={t("Add template")}
            size="sm"
            fullWidth={false}
            onPress={openCreate}
            icon={<Ionicons name="add" size={16} color={colors.onBrand} />}
          />
        </View>

        {templates.length === 0 ? (
          <EmptyView
            icon="repeat-outline"
            title={t("No recurring templates yet")}
            description={t(
              "Create a daily, weekly or monthly template, then generate occurrences into a date range. Each occurrence becomes an independent task.",
            )}
            action={
              <Button
                label={t("Add template")}
                size="sm"
                fullWidth={false}
                onPress={openCreate}
              />
            }
          />
        ) : (
          templates.map((template) => (
            <RecurringCard
              key={template.id}
              template={template}
              onEdit={() => openEdit(template)}
              onDelete={() => confirmDelete(template)}
              onGenerate={() => openGenerate(template)}
              onToggleActive={() => toggleMutation.mutate(template)}
              toggling={
                toggleMutation.isPending &&
                toggleMutation.variables?.id === template.id
              }
              deleting={
                deleteMutation.isPending &&
                deleteMutation.variables === template.id
              }
            />
          ))
        )}
      </ScrollView>

      <Modal
        visible={formOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saveMutation.isPending) resetForm();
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
              {editingTemplate
                ? t("Edit recurring template")
                : t("Create recurring template")}
            </Text>
            <ScrollView
              contentContainerStyle={styles.formContent}
              keyboardShouldPersistTaps="handled"
            >
              <TextField
                label={t("Title")}
                value={title}
                onChangeText={setTitle}
                placeholder={t("e.g. Weekly review")}
                maxLength={200}
                error={fieldErrors.title}
                editable={!saveMutation.isPending}
                required
              />
              <TextField
                label={t("Description")}
                value={description}
                onChangeText={setDescription}
                placeholder={t("Optional details")}
                multiline
                editable={!saveMutation.isPending}
                error={fieldErrors.description}
              />

              <View style={styles.fieldGroup}>
                <Text style={[styles.groupLabel, { color: colors.textPrimary }]}>
                  {t("Priority")}
                </Text>
                <View style={styles.chipRow}>
                  {TASK_PRIORITY_OPTIONS.map((option) => {
                    const selected = priority === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        onPress={() => setPriority(option.value)}
                        disabled={saveMutation.isPending}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected
                              ? colors.brand
                              : colors.surfaceMuted,
                            borderColor: selected ? colors.brand : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              color: selected
                                ? colors.onBrand
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {t(option.label)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.groupLabel, { color: colors.textPrimary }]}>
                  {t("Frequency")}
                </Text>
                <View style={styles.chipRow}>
                  {FREQUENCY_OPTIONS.map((option) => {
                    const selected = frequency === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        onPress={() => setFrequency(option.value)}
                        disabled={saveMutation.isPending}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected
                              ? colors.brand
                              : colors.surfaceMuted,
                            borderColor: selected ? colors.brand : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              color: selected
                                ? colors.onBrand
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {t(option.label)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <TextField
                label={t("Interval (days)")}
                value={intervalValue}
                onChangeText={setIntervalValue}
                keyboardType="number-pad"
                error={fieldErrors.interval}
                editable={!saveMutation.isPending}
                required
              />

              {frequency === "WEEKLY" ? (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.groupLabel, { color: colors.textPrimary }]}>
                    {t("Select weekdays")}
                  </Text>
                  <View style={styles.chipRow}>
                    {WEEKDAY_OPTIONS.map((option) => {
                      const selected = weekdays.includes(option.value);
                      return (
                        <Pressable
                          key={option.value}
                          onPress={() => toggleWeekday(option.value)}
                          disabled={saveMutation.isPending}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: selected
                                ? colors.brand
                                : colors.surfaceMuted,
                              borderColor: selected
                                ? colors.brand
                                : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              {
                                color: selected
                                  ? colors.onBrand
                                  : colors.textSecondary,
                              },
                            ]}
                          >
                            {t(option.short)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={[styles.helperText, { color: colors.textMuted }]}>
                    {t("Uses the weekday of the start date")}
                  </Text>
                </View>
              ) : null}

              <TextField
                label={t("Start date")}
                value={startDate}
                onChangeText={setStartDate}
                placeholder="2027-01-15"
                keyboardType="numbers-and-punctuation"
                error={fieldErrors.startDate}
                editable={!saveMutation.isPending}
                required
              />
              <TextField
                label={t("End date (optional)")}
                value={endDate}
                onChangeText={setEndDate}
                placeholder="2027-12-31"
                keyboardType="numbers-and-punctuation"
                error={fieldErrors.endDate}
                editable={!saveMutation.isPending}
              />

              {formError ? (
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
                    {formError}
                  </Text>
                </View>
              ) : null}

              <View style={styles.modalActions}>
                <Button
                  label={t("Cancel")}
                  variant="secondary"
                  onPress={resetForm}
                  disabled={saveMutation.isPending}
                  style={styles.modalAction}
                />
                <Button
                  label={
                    saveMutation.isPending
                      ? t("Saving...")
                      : editingTemplate
                        ? t("Save")
                        : t("Add")
                  }
                  onPress={handleSave}
                  loading={saveMutation.isPending}
                  style={styles.modalAction}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={Boolean(generatingTemplate)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!generateMutation.isPending) setGeneratingTemplate(null);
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
              {t("Generate occurrences")}
            </Text>
            {generatingTemplate ? (
              <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
                {generatingTemplate.title} - {describeRule(generatingTemplate, t)}
              </Text>
            ) : null}
            <TextField
              label={t("From date")}
              value={generateFrom}
              onChangeText={setGenerateFrom}
              placeholder="2027-01-15"
              keyboardType="numbers-and-punctuation"
              editable={!generateMutation.isPending}
              required
            />
            <TextField
              label={t("To date")}
              value={generateTo}
              onChangeText={setGenerateTo}
              placeholder="2027-02-15"
              keyboardType="numbers-and-punctuation"
              editable={!generateMutation.isPending}
              required
            />
            <Text style={[styles.helperText, { color: colors.textMuted }]}>
              {t(
                "Re-running generation never duplicates existing dates. Existing occurrences are skipped.",
              )}
            </Text>
            {generateError ? (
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
                  {generateError}
                </Text>
              </View>
            ) : null}
            <View style={styles.modalActions}>
              <Button
                label={t("Cancel")}
                variant="secondary"
                onPress={() => setGeneratingTemplate(null)}
                disabled={generateMutation.isPending}
                style={styles.modalAction}
              />
              <Button
                label={
                  generateMutation.isPending ? t("Generating...") : t("Generate")
                }
                onPress={handleGenerate}
                loading={generateMutation.isPending}
                style={styles.modalAction}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  stateWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 12,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  summary: {
    fontSize: 12,
    fontWeight: "600",
  },
  card: {
    gap: 10,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  occurrenceCount: {
    fontSize: 12,
    fontWeight: "600",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
  },
  metaBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  metaRow: {
    gap: 2,
  },
  metaLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  metaValue: {
    fontSize: 13,
    fontWeight: "500",
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  pausedHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 40,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 12,
    maxHeight: "100%",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  modalSubtitle: {
    fontSize: 13,
    marginTop: -6,
    lineHeight: 18,
  },
  formContent: {
    gap: 12,
    paddingBottom: 4,
  },
  fieldGroup: {
    gap: 6,
  },
  groupLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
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
