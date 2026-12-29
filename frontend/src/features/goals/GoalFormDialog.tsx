import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "../../components/ui/Button";
import { FormField, Input, Select, Textarea } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import {
  fromDateInputValue,
  minutesToHoursInput,
  toDateInputValue,
} from "../../lib/dates";
import { GOAL_STATUS_OPTIONS } from "../../lib/constants";
import {
  createGoal,
  updateGoal,
} from "../../services/api/goals";
import { invalidateGoalRelated } from "../../services/api/invalidation";
import { getApiErrorMessage } from "../../services/api/client";
import type { Goal, GoalPayload, GoalStatus } from "../../types/api";

export function GoalFormDialog({
  open,
  onClose,
  goal,
}: {
  open: boolean;
  onClose: () => void;
  goal?: Goal | null;
}) {
  if (!open) return null;

  return <GoalFormDialogContent open={open} onClose={onClose} goal={goal} />;
}

function GoalFormDialogContent({
  open,
  onClose,
  goal,
}: {
  open: boolean;
  onClose: () => void;
  goal?: Goal | null;
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [title, setTitle] = useState(goal?.title ?? "");
  const [description, setDescription] = useState(goal?.description ?? "");
  const [status, setStatus] = useState<GoalStatus>(
    goal?.status ?? "NOT_STARTED",
  );
  const [startDate, setStartDate] = useState(
    toDateInputValue(goal?.startDate),
  );
  const [targetDate, setTargetDate] = useState(
    toDateInputValue(goal?.targetDate),
  );
  const [targetHours, setTargetHours] = useState(
    minutesToHoursInput(goal?.targetMinutes),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: (payload: GoalPayload) =>
      goal ? updateGoal(goal.id, payload) : createGoal(payload),
    onSuccess: async () => {
      await invalidateGoalRelated(queryClient);
      notify(goal ? "Goal updated." : "Goal created.");
      onClose();
    },
    onError: (error) => {
      setFormError(getApiErrorMessage(error));
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors: Record<string, string> = {};
    const trimmedTitle = title.trim();

    if (trimmedTitle.length < 2) {
      errors.title = "Title must be at least 2 characters.";
    } else if (trimmedTitle.length > 150) {
      errors.title = "Title must be 150 characters or fewer.";
    }

    if (
      description.trim().length > 5000
    ) {
      errors.description = "Description must be 5000 characters or fewer.";
    }

    if (startDate && targetDate && targetDate < startDate) {
      errors.targetDate = "Target date cannot be earlier than start date.";
    }

    let targetMinutes: number | null = null;
    if (targetHours.trim() !== "") {
      const hours = Number(targetHours);
      if (!Number.isFinite(hours) || hours <= 0) {
        errors.targetHours = "Enter a positive number of hours.";
      } else {
        const minutes = Math.round(hours * 60);
        if (minutes < 1) {
          errors.targetHours = "Target must be at least 0.02 hours (1 minute).";
        } else {
          targetMinutes = minutes;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    mutation.mutate({
      title: trimmedTitle,
      description: description.trim() ? description.trim() : null,
      status,
      startDate: fromDateInputValue(startDate),
      targetDate: fromDateInputValue(targetDate),
      targetMinutes,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={goal ? "Edit goal" : "Create goal"}
      description={
        goal
          ? "Update the goal details, dates, status or optional time target."
          : "Set a clear goal for 2027. Dates and target hours are optional."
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
            {goal ? "Save changes" : "Create goal"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <FormField
          label="Title"
          htmlFor={`${formId}-title`}
          required
          error={fieldErrors.title}
        >
          <Input
            id={`${formId}-title`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Learn TypeScript deeply"
            maxLength={150}
            autoFocus
          />
        </FormField>

        <FormField
          label="Description"
          htmlFor={`${formId}-description`}
          error={fieldErrors.description}
        >
          <Textarea
            id={`${formId}-description`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Why does this goal matter and what does success look like?"
            rows={3}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Status" htmlFor={`${formId}-status`}>
            <Select
              id={`${formId}-status`}
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as GoalStatus)
              }
            >
              {GOAL_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            label="Target hours"
            htmlFor={`${formId}-target`}
            hint="Optional. Tracked task time reduces the remaining target."
            error={fieldErrors.targetHours}
          >
            <Input
              id={`${formId}-target`}
              type="number"
              min="0.02"
              step="any"
              inputMode="decimal"
              value={targetHours}
              onChange={(event) => setTargetHours(event.target.value)}
              placeholder="e.g. 400"
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Start date" htmlFor={`${formId}-start`}>
            <Input
              id={`${formId}-start`}
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </FormField>

          <FormField
            label="Target date"
            htmlFor={`${formId}-target-date`}
            error={fieldErrors.targetDate}
          >
            <Input
              id={`${formId}-target-date`}
              type="date"
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
            />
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
