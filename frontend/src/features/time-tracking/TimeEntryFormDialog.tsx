import { useId, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "../../components/ui/Button";
import { FormField, Input, Select, Textarea } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateTimeEntryRelated } from "../../services/api/invalidation";
import {
  createTimeEntry,
  updateTimeEntry,
} from "../../services/api/timeEntries";
import { useI18n } from "../i18n/I18nContext";
import type { TimeEntry } from "../../types/api";

export interface GoalOption {
  id: string;
  title: string;
}

export interface TaskOption {
  id: string;
  title: string;
  goalId?: string | null;
}

function localDateInput(value?: string | null): string {
  // activityDate is date-only data stored at UTC midnight; preserve its calendar day.
  if (value && /^\\d{4}-\\d{2}-\\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  const date = value ? new Date(value) : new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function TimeEntryFormDialog({
  open,
  onClose,
  entry,
  goalOptions,
  taskOptions,
}: {
  open: boolean;
  onClose: () => void;
  entry?: TimeEntry | null;
  goalOptions: GoalOption[];
  taskOptions: TaskOption[];
}) {
  if (!open) return null;

  return (
    <TimeEntryFormDialogContent
      open={open}
      onClose={onClose}
      entry={entry}
      goalOptions={goalOptions}
      taskOptions={taskOptions}
    />
  );
}

function TimeEntryFormDialogContent({
  open,
  onClose,
  entry,
  goalOptions,
  taskOptions,
}: {
  open: boolean;
  onClose: () => void;
  entry?: TimeEntry | null;
  goalOptions: GoalOption[];
  taskOptions: TaskOption[];
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();

  const initialMinutes = Math.max(1, entry?.durationMinutes ?? 30);
  const [goalId, setGoalId] = useState(entry?.goalId ?? entry?.goal?.id ?? "");
  const [taskId, setTaskId] = useState(entry?.taskId ?? "");
  const [hours, setHours] = useState(String(Math.floor(initialMinutes / 60)));
  const [minutes, setMinutes] = useState(String(initialMinutes % 60));
  const [activityDate, setActivityDate] = useState(
    localDateInput(entry?.activityDate ?? entry?.startAt),
  );
  const [note, setNote] = useState(entry?.note ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const availableTasks = useMemo(
    () => taskOptions.filter((task) => task.goalId === goalId),
    [goalId, taskOptions],
  );

  const mutation = useMutation({
    mutationFn: (payload: {
      goalId: string;
      taskId: string | null;
      durationMinutes: number;
      activityDate: string;
      note: string | null;
    }) => {
      const data = {
        goalId: payload.goalId,
        taskId: payload.taskId,
        durationMinutes: payload.durationMinutes,
        activityDate: payload.activityDate,
        note: payload.note,
      };
      return entry
        ? updateTimeEntry(entry.id, data)
        : createTimeEntry({ ...data, source: "MANUAL" });
    },
    onSuccess: async () => {
      await invalidateTimeEntryRelated(queryClient);
      notify(t(entry ? "Time entry updated." : "Manual time entry added."));
      onClose();
    },
    onError: (error) => setFormError(getApiErrorMessage(error)),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors: Record<string, string> = {};
    const hoursText = hours.trim();
    const minutesText = minutes.trim();

    if (!goalId) errors.goalId = t("Goal is required.");
    if (!/^\d+$/.test(hoursText)) {
      errors.hours = t("Hours must be a whole number between 0 and 24.");
    }
    if (!/^\d+$/.test(minutesText)) {
      errors.minutes = t("Minutes must be a whole number between 0 and 59.");
    }

    const hoursValue = Number(hoursText);
    const minutesValue = Number(minutesText);

    if (Number.isInteger(hoursValue) && (hoursValue < 0 || hoursValue > 24)) {
      errors.hours = t("Hours must be a whole number between 0 and 24.");
    }
    if (
      Number.isInteger(minutesValue) &&
      (minutesValue < 0 || minutesValue > 59)
    ) {
      errors.minutes = t("Minutes must be a whole number between 0 and 59.");
    }

    const totalMinutes = hoursValue * 60 + minutesValue;
    if (
      !errors.hours &&
      !errors.minutes &&
      (!Number.isInteger(totalMinutes) ||
        totalMinutes < 1 ||
        totalMinutes > 1440)
    ) {
      errors.minutes = t("Duration must be between 1 minute and 24 hours.");
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(activityDate)) {
      errors.activityDate = t("Use the format YYYY-MM-DD.");
    }
    if (note.length > 5000) {
      errors.note = t("Description must be 5000 characters or fewer.");
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    mutation.mutate({
      goalId,
      taskId: taskId || null,
      durationMinutes: totalMinutes,
      activityDate,
      note: note.trim() || null,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={t(entry ? "Edit time entry" : "Add manual time entry")}
      description={t("Duration is saved immediately as actual tracked time.")}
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
            {t(entry ? "Save changes" : "Save time")}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <FormField label={t("Goal")} htmlFor={`${formId}-goal`} required error={fieldErrors.goalId}>
          <Select
            id={`${formId}-goal`}
            value={goalId}
            onChange={(event) => {
              setGoalId(event.target.value);
              setTaskId("");
            }}
            required
          >
            <option value="">{t("Select goal")}</option>
            {goalOptions.map((goal) => (
              <option key={goal.id} value={goal.id}>
                {goal.title}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label={t("Task (optional)")} htmlFor={`${formId}-task`}>
          <Select
            id={`${formId}-task`}
            value={taskId}
            disabled={!goalId}
            onChange={(event) => setTaskId(event.target.value)}
          >
            <option value="">{t("No task (unassigned)")}</option>
            {availableTasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))}
          </Select>
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("Hours")} htmlFor={`${formId}-hours`} error={fieldErrors.hours}>
            <Input
              id={`${formId}-hours`}
              type="number"
              min={0}
              max={24}
              step={1}
              inputMode="numeric"
              value={hours}
              onChange={(event) => setHours(event.target.value)}
            />
          </FormField>
          <FormField label={t("Minutes")} htmlFor={`${formId}-minutes`} error={fieldErrors.minutes}>
            <Input
              id={`${formId}-minutes`}
              type="number"
              min={0}
              max={59}
              step={1}
              inputMode="numeric"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
          </FormField>
        </div>

        <FormField
          label={t("Activity date")}
          htmlFor={`${formId}-activity-date`}
          required
          error={fieldErrors.activityDate}
        >
          <Input
            id={`${formId}-activity-date`}
            type="date"
            value={activityDate}
            onChange={(event) => setActivityDate(event.target.value)}
          />
        </FormField>

        <FormField
          label={t("Description (optional)")}
          htmlFor={`${formId}-note`}
          error={fieldErrors.note}
        >
          <Textarea
            id={`${formId}-note`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            placeholder={t("Optional note about what you worked on")}
          />
        </FormField>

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
