import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "../../components/ui/Button";
import { FormField, Input, Select, Textarea } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import {
  RECURRENCE_FREQUENCY_OPTIONS,
  TASK_PRIORITY_OPTIONS,
  WEEKDAY_OPTIONS,
} from "../../lib/constants";
import {
  fromDateInputValue,
  toDateInputValue,
  todayDateOnly,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateRecurringRelated } from "../../services/api/invalidation";
import {
  createRecurringTask,
  updateRecurringTask,
} from "../../services/api/recurringTasks";
import type {
  RecurrenceFrequency,
  RecurringTask,
  RecurringTaskPayload,
  TaskPriority,
} from "../../types/api";

export function RecurringTaskFormDialog({
  open,
  onClose,
  template,
}: {
  open: boolean;
  onClose: () => void;
  template?: RecurringTask | null;
}) {
  if (!open) return null;

  return (
    <RecurringTaskFormDialogContent
      open={open}
      onClose={onClose}
      template={template}
    />
  );
}

function RecurringTaskFormDialogContent({
  open,
  onClose,
  template,
}: {
  open: boolean;
  onClose: () => void;
  template?: RecurringTask | null;
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();

  const [title, setTitle] = useState(template?.title ?? "");
  const [description, setDescription] = useState(
    template?.description ?? "",
  );
  const [priority, setPriority] = useState<TaskPriority>(
    template?.priority ?? "MEDIUM",
  );
  const [frequency, setFrequency] = useState<RecurrenceFrequency>(
    template?.frequency ?? "DAILY",
  );
  const [interval, setIntervalValue] = useState(
    String(template?.interval ?? 1),
  );
  const [startDate, setStartDate] = useState(
    template ? toDateInputValue(template.startDate) : todayDateOnly(),
  );
  const [endDate, setEndDate] = useState(
    toDateInputValue(template?.endDate),
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    template?.weekdays ?? [],
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: (payload: RecurringTaskPayload) =>
      template
        ? updateRecurringTask(template.id, payload)
        : createRecurringTask(payload),
    onSuccess: async () => {
      await invalidateRecurringRelated(queryClient);
      notify(
        template
          ? t("Recurring template updated. Existing occurrences were not changed.")
          : t("Recurring template created."),
      );
      onClose();
    },
    onError: (error) => setFormError(getApiErrorMessage(error)),
  });

  const handleFrequencyChange = (next: RecurrenceFrequency) => {
    setFrequency(next);
    if (next !== "WEEKLY") {
      setWeekdays([]);
    }
  };

  const toggleWeekday = (day: number) => {
    setWeekdays((current) =>
      current.includes(day)
        ? current.filter((item) => item !== day)
        : [...current, day].sort((a, b) => a - b),
    );
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors: Record<string, string> = {};
    const trimmedTitle = title.trim();

    if (trimmedTitle.length < 2) {
      errors.title = t("Title must be at least 2 characters.");
    } else if (trimmedTitle.length > 200) {
      errors.title = t("Title must be 200 characters or fewer.");
    }

    if (description.trim().length > 5000) {
      errors.description = t("Description must be 5000 characters or fewer.");
    }

    const parsedInterval = Number(interval);
    if (
      !Number.isInteger(parsedInterval) ||
      parsedInterval < 1 ||
      parsedInterval > 365
    ) {
      errors.interval = t("Interval must be a whole number from 1 to 365.");
    }

    if (!startDate) {
      errors.startDate = t("Start date is required.");
    }

    if (startDate && endDate && endDate < startDate) {
      errors.endDate = t("End date must be on or after the start date.");
    }

    if (frequency === "WEEKLY") {
      const unique = new Set(weekdays);
      if (
        unique.size !== weekdays.length ||
        weekdays.some((day) => day < 0 || day > 6)
      ) {
        errors.weekdays = t("Select valid weekdays between Sunday and Saturday.");
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});

    const startDateIso = fromDateInputValue(startDate);
    const endDateIso = fromDateInputValue(endDate);
    const cleanWeekdays = frequency === "WEEKLY" ? [...weekdays].sort() : [];

    if (template) {
      mutation.mutate({
        title: trimmedTitle,
        description: description.trim() ? description.trim() : null,
        priority,
        frequency,
        interval: parsedInterval,
        weekdays: cleanWeekdays,
        startDate: startDateIso!,
        endDate: endDateIso,
      });
    } else {
      mutation.mutate({
        title: trimmedTitle,
        description: description.trim() ? description.trim() : undefined,
        priority,
        frequency,
        interval: parsedInterval,
        weekdays: cleanWeekdays,
        startDate: startDateIso!,
        endDate: endDateIso ?? undefined,
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={t(template ? "Edit recurring template" : "Create recurring template")}
      description={
        template
          ? t("Changes apply to future generations only. Existing generated occurrences are never rewritten automatically.")
          : t("Define a repeating pattern, then generate occurrences into a chosen date range. Each occurrence becomes a normal, independent task.")
      }
      size="lg"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {t("Cancel")}
          </Button>
          <Button type="submit" form={formId} loading={mutation.isPending}>
            {template ? t("Save changes") : t("Create template")}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <FormField
          label={t("Title")}
          htmlFor={`${formId}-title`}
          required
          error={fieldErrors.title}
        >
          <Input
            id={`${formId}-title`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("e.g. Weekly planning review")}
            maxLength={200}
            autoFocus
          />
        </FormField>

        <FormField
          label={t("Description")}
          htmlFor={`${formId}-description`}
          error={fieldErrors.description}
        >
          <Textarea
            id={`${formId}-description`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            placeholder={t("Optional details copied to each generated occurrence")}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("Priority")} htmlFor={`${formId}-priority`}>
            <Select
              id={`${formId}-priority`}
              value={priority}
              onChange={(event) =>
                setPriority(event.target.value as TaskPriority)
              }
            >
              {TASK_PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label={t("Frequency")} htmlFor={`${formId}-frequency`}>
            <Select
              id={`${formId}-frequency`}
              value={frequency}
              onChange={(event) =>
                handleFrequencyChange(event.target.value as RecurrenceFrequency)
              }
            >
              {RECURRENCE_FREQUENCY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            label={t("Interval")}
            htmlFor={`${formId}-interval`}
            required
            hint={
              frequency === "DAILY"
                ? t("Every N days")
                : frequency === "WEEKLY"
                  ? t("Every N weeks")
                  : t("Every N months")
            }
            error={fieldErrors.interval}
          >
            <Input
              id={`${formId}-interval`}
              type="number"
              min={1}
              max={365}
              step={1}
              inputMode="numeric"
              value={interval}
              onChange={(event) => setIntervalValue(event.target.value)}
            />
          </FormField>

          <FormField
            label={t("Start date")}
            htmlFor={`${formId}-start`}
            required
            error={fieldErrors.startDate}
          >
            <Input
              id={`${formId}-start`}
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </FormField>

          <FormField
            label={t("End date")}
            htmlFor={`${formId}-end`}
            hint={t("Optional")}
            error={fieldErrors.endDate}
          >
            <Input
              id={`${formId}-end`}
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </FormField>
        </div>

        {frequency === "WEEKLY" ? (
          <fieldset>
            <legend className="text-sm font-medium text-text-primary">
              {t("Weekdays")}
            </legend>
            <p className="mt-1 text-xs text-text-muted">
              {t("Weeks are anchored on Sunday. Leave every day unselected to repeat on the weekday of the start date.")}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {WEEKDAY_OPTIONS.map((day) => {
                const selected = weekdays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    aria-pressed={selected}
                    aria-label={t(day.label)}
                    title={t(day.label)}
                    onClick={() => toggleWeekday(day.value)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                      selected
                        ? "border-brand bg-brand text-on-brand"
                        : "border-border-strong bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                    }`}
                  >
                    {t(day.short)}
                  </button>
                );
              })}
            </div>
            {fieldErrors.weekdays ? (
              <p className="mt-1.5 text-xs font-medium text-crimson" role="alert">
                {fieldErrors.weekdays}
              </p>
            ) : null}
          </fieldset>
        ) : null}

        {frequency === "MONTHLY" ? (
          <p className="rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-text-secondary">
            {t("Monthly occurrences repeat on the start date’s day of month. For day 29, 30 or 31 in shorter months, the last valid day of that month is used.")}
          </p>
        ) : null}

        {formError ? (
          <p
            role="alert"
            className="rounded-lg border border-crimson/30 bg-crimson-soft px-3 py-2 text-sm font-medium text-crimson"
          >
            {formError}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
