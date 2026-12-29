import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "../../components/ui/Button";
import { FormField, Input, Textarea } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import { fromDateInputValue, toDateInputValue } from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateMilestoneRelated } from "../../services/api/invalidation";
import {
  createMilestone,
  updateMilestone,
} from "../../services/api/milestones";
import type { Milestone, MilestonePayload } from "../../types/api";

export function MilestoneFormDialog({
  open,
  onClose,
  goalId,
  milestone,
}: {
  open: boolean;
  onClose: () => void;
  goalId: string;
  milestone?: Milestone | null;
}) {
  if (!open) return null;

  return (
    <MilestoneFormDialogContent
      open={open}
      onClose={onClose}
      goalId={goalId}
      milestone={milestone}
    />
  );
}

function MilestoneFormDialogContent({
  open,
  onClose,
  goalId,
  milestone,
}: {
  open: boolean;
  onClose: () => void;
  goalId: string;
  milestone?: Milestone | null;
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();

  const [title, setTitle] = useState(milestone?.title ?? "");
  const [description, setDescription] = useState(
    milestone?.description ?? "",
  );
  const [dueDate, setDueDate] = useState(
    toDateInputValue(milestone?.dueDate),
  );
  const [isCompleted, setIsCompleted] = useState(
    milestone?.isCompleted ?? false,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: (payload: MilestonePayload) =>
      milestone
        ? updateMilestone(milestone.id, payload)
        : createMilestone(goalId, payload),
    onSuccess: async () => {
      await invalidateMilestoneRelated(queryClient);
      notify(t(milestone ? "Milestone updated." : "Milestone created."));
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
    } else if (trimmedTitle.length > 150) {
      errors.title = t("Title must be 150 characters or fewer.");
    }

    if (description.trim().length > 5000) {
      errors.description = t("Description must be 5000 characters or fewer.");
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    mutation.mutate({
      title: trimmedTitle,
      description: description.trim() ? description.trim() : null,
      dueDate: fromDateInputValue(dueDate),
      isCompleted,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={t(milestone ? "Edit milestone" : "Add milestone")}
      description={t("Milestones appear in order on the goal page and on the calendar when they have a due date.")}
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
            {t(milestone ? "Save changes" : "Add milestone")}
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
            placeholder={t("e.g. Finish core module")}
            maxLength={150}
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
            placeholder={t("Optional details about this milestone")}
          />
        </FormField>

        <FormField
          label={t("Due date")}
          htmlFor={`${formId}-due`}
          hint={t("Optional. Used for the calendar and roadmap.")}
        >
          <Input
            id={`${formId}-due`}
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </FormField>

        <label className="flex items-center gap-2.5 text-sm text-text-primary">
          <input
            type="checkbox"
            checked={isCompleted}
            onChange={(event) => setIsCompleted(event.target.checked)}
            className="h-4 w-4 rounded border-border-strong accent-[var(--brand)]"
          />
          {t("Mark milestone as completed")}
        </label>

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
