import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "../../components/ui/Button";
import { FormField, Input, Select, Textarea } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import { SCHEDULE_STATUS_OPTIONS } from "../../lib/constants";
import {
  fromDateTimeLocalValue,
  toDateTimeLocalFromDate,
  toDateTimeLocalValue,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateScheduleRelated } from "../../services/api/invalidation";
import {
  createSchedule,
  updateSchedule,
} from "../../services/api/schedules";
import type {
  Schedule,
  SchedulePayload,
  ScheduleStatus,
} from "../../types/api";
import type { TaskOption } from "../time-tracking/TimeEntryFormDialog";

export function ScheduleFormDialog({
  open,
  onClose,
  schedule,
  defaultStart,
  defaultEnd,
  taskOptions,
}: {
  open: boolean;
  onClose: () => void;
  schedule?: Schedule | null;
  defaultStart?: Date | null;
  defaultEnd?: Date | null;
  taskOptions: TaskOption[];
}) {
  if (!open) return null;

  return (
    <ScheduleFormDialogContent
      open={open}
      onClose={onClose}
      schedule={schedule}
      defaultStart={defaultStart}
      defaultEnd={defaultEnd}
      taskOptions={taskOptions}
    />
  );
}

function ScheduleFormDialogContent({
  open,
  onClose,
  schedule,
  defaultStart,
  defaultEnd,
  taskOptions,
}: {
  open: boolean;
  onClose: () => void;
  schedule?: Schedule | null;
  defaultStart?: Date | null;
  defaultEnd?: Date | null;
  taskOptions: TaskOption[];
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();

  const baseStart = defaultStart ?? new Date();
  const baseEnd = defaultEnd ?? new Date(baseStart.getTime() + 60 * 60 * 1000);

  const [title, setTitle] = useState(schedule?.title ?? "");
  const [description, setDescription] = useState(
    schedule?.description ?? "",
  );
  const [startLocal, setStartLocal] = useState(
    schedule
      ? toDateTimeLocalValue(schedule.startAt)
      : toDateTimeLocalFromDate(baseStart),
  );
  const [endLocal, setEndLocal] = useState(
    schedule
      ? toDateTimeLocalValue(schedule.endAt)
      : toDateTimeLocalFromDate(baseEnd),
  );
  const [status, setStatus] = useState<ScheduleStatus>(
    schedule?.status ?? "PLANNED",
  );
  const [taskId, setTaskId] = useState(schedule?.taskId ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: (payload: SchedulePayload) =>
      schedule ? updateSchedule(schedule.id, payload) : createSchedule(payload),
    onSuccess: async () => {
      await invalidateScheduleRelated(queryClient);
      notify(t(schedule ? "Schedule updated." : "Schedule created."));
      onClose();
    },
    onError: (error) => setFormError(getApiErrorMessage(error)),
  });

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

    const startIso = fromDateTimeLocalValue(startLocal);
    const endIso = fromDateTimeLocalValue(endLocal);
    const startDate = startIso ? new Date(startIso) : null;
    const endDate = endIso ? new Date(endIso) : null;

    if (!startLocal || !startIso || !startDate) {
      errors.startAt = t("Start date and time are required.");
    }

    if (!endLocal || !endIso || !endDate) {
      errors.endAt = t("End date and time are required.");
    }

    if (startDate && endDate && endDate.getTime() <= startDate.getTime()) {
      errors.endAt = t("End time must be after start time.");
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    mutation.mutate({
      title: trimmedTitle,
      description: description.trim() ? description.trim() : null,
      startAt: startIso!,
      endAt: endIso!,
      status,
      taskId: taskId || null,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={t(schedule ? "Edit schedule block" : "Add schedule block")}
      description={t("Schedules are planned time blocks. They appear on the calendar and are never counted as actual tracked time.")}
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
            {schedule ? t("Save changes") : t("Add schedule")}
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
            placeholder={t("e.g. Deep work: project refactor")}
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
            rows={2}
            placeholder={t("Optional details or goal for this time block")}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={t("Start")}
            htmlFor={`${formId}-start`}
            required
            error={fieldErrors.startAt}
            hint={t("Local time")}
          >
            <Input
              id={`${formId}-start`}
              type="datetime-local"
              value={startLocal}
              step={60}
              onChange={(event) => setStartLocal(event.target.value)}
            />
          </FormField>

          <FormField
            label={t("End")}
            htmlFor={`${formId}-end`}
            required
            error={fieldErrors.endAt}
            hint={t("Local time; must be after start")}
          >
            <Input
              id={`${formId}-end`}
              type="datetime-local"
              value={endLocal}
              step={60}
              onChange={(event) => setEndLocal(event.target.value)}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("Status")} htmlFor={`${formId}-status`}>
            <Select
              id={`${formId}-status`}
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as ScheduleStatus)
              }
            >
              {SCHEDULE_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label={t("Linked task")} htmlFor={`${formId}-task`}>
            <Select
              id={`${formId}-task`}
              value={taskId}
              onChange={(event) => setTaskId(event.target.value)}
            >
              <option value="">{t("No linked task")}</option>
              {taskOptions.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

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
