import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "../../components/ui/Button";
import { FormField, Input, Select, Textarea } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import {
  fromDateTimeLocalValue,
  toDateTimeLocalFromDate,
  toDateTimeLocalValue,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateTimeEntryRelated } from "../../services/api/invalidation";
import {
  createTimeEntry,
  updateTimeEntry,
} from "../../services/api/timeEntries";
import type { TimeEntry } from "../../types/api";

export interface TaskOption {
  id: string;
  title: string;
}

export function TimeEntryFormDialog({
  open,
  onClose,
  entry,
  taskOptions,
}: {
  open: boolean;
  onClose: () => void;
  entry?: TimeEntry | null;
  taskOptions: TaskOption[];
}) {
  if (!open) return null;

  return (
    <TimeEntryFormDialogContent
      open={open}
      onClose={onClose}
      entry={entry}
      taskOptions={taskOptions}
    />
  );
}

function TimeEntryFormDialogContent({
  open,
  onClose,
  entry,
  taskOptions,
}: {
  open: boolean;
  onClose: () => void;
  entry?: TimeEntry | null;
  taskOptions: TaskOption[];
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

  const [taskId, setTaskId] = useState(entry?.taskId ?? "");
  const [startLocal, setStartLocal] = useState(
    entry
      ? toDateTimeLocalValue(entry.startAt)
      : toDateTimeLocalFromDate(oneHourAgo),
  );
  const [endLocal, setEndLocal] = useState(
    entry
      ? toDateTimeLocalValue(entry.endAt)
      : toDateTimeLocalFromDate(now),
  );
  const [note, setNote] = useState(entry?.note ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const editingActiveEntry = Boolean(entry && entry.endAt === null);

  const mutation = useMutation({
    mutationFn: (payload: {
      startAt: string;
      endAt?: string | null;
      taskId: string | null;
      note: string | null;
    }) =>
      entry
        ? updateTimeEntry(entry.id, payload)
        : createTimeEntry({
            startAt: payload.startAt,
            endAt: payload.endAt ?? undefined,
            taskId: payload.taskId,
            note: payload.note,
          }),
    onSuccess: async () => {
      await invalidateTimeEntryRelated(queryClient);
      notify(entry ? "Time entry updated." : "Manual time entry added.");
      onClose();
    },
    onError: (error) => setFormError(getApiErrorMessage(error)),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors: Record<string, string> = {};
    const startIso = fromDateTimeLocalValue(startLocal);
    const startDate = startIso ? new Date(startIso) : null;
    const endIso = fromDateTimeLocalValue(endLocal);
    const endDate = endIso ? new Date(endIso) : null;

    if (!startLocal || !startIso || !startDate) {
      errors.startAt = "Start date and time are required.";
    }

    const allowEmptyEnd = editingActiveEntry;
    if (!endLocal && !allowEmptyEnd) {
      errors.endAt = "End date and time are required.";
    }

    if (endLocal && (!endIso || !endDate)) {
      errors.endAt = "Enter a valid end date and time.";
    }

    if (startDate && endDate && endDate.getTime() <= startDate.getTime()) {
      errors.endAt = "End time must be after start time.";
    }

    if (note.length > 5000) {
      errors.note = "Note must be 5000 characters or fewer.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    mutation.mutate({
      startAt: startIso!,
      endAt: endIso ?? null,
      taskId: taskId || null,
      note: note.trim() ? note.trim() : null,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={entry ? "Edit time entry" : "Add manual time entry"}
      description={
        entry
          ? "Update the task, start or end time and note. Duration is recalculated from the timestamps."
          : "Record work you already completed. Duration is calculated from the start and end timestamps."
      }
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={mutation.isPending}>
            {entry ? "Save changes" : "Add entry"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <FormField label="Task" htmlFor={`${formId}-task`}>
          <Select
            id={`${formId}-task`}
            value={taskId}
            onChange={(event) => setTaskId(event.target.value)}
          >
            <option value="">No task (unassigned)</option>
            {taskOptions.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))}
          </Select>
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Start"
            htmlFor={`${formId}-start`}
            required
            error={fieldErrors.startAt}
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
            label="End"
            htmlFor={`${formId}-end`}
            required={!editingActiveEntry}
            hint={
              editingActiveEntry
                ? "Leave blank to keep this timer running, or set an end time to stop it."
                : "Must be after the start time."
            }
            error={fieldErrors.endAt}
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

        <FormField
          label="Note"
          htmlFor={`${formId}-note`}
          error={fieldErrors.note}
        >
          <Textarea
            id={`${formId}-note`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            placeholder="Optional note about what you worked on"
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
