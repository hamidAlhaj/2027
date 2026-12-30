import { useId, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "../../components/ui/Button";
import { FormField, Input, Select, Textarea } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import { TASK_PRIORITY_OPTIONS } from "../../lib/constants";
import { fromDateInputValue, toDateInputValue } from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { getGoal } from "../../services/api/goals";
import { invalidateTaskRelated } from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import { createTask, updateTask } from "../../services/api/tasks";
import type {
  Goal,
  Task,
  TaskPayload,
  TaskPriority,
} from "../../types/api";

export function TaskFormDialog({
  open,
  onClose,
  task,
  parentTask,
  goals,
  allTasks,
  defaultGoalId,
  defaultDueDate,
}: {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  parentTask?: Task | null;
  goals: Goal[];
  allTasks: Task[];
  defaultGoalId?: string | null;
  defaultDueDate?: string | null;
}) {
  if (!open) return null;

  return (
    <TaskFormDialogContent
      open={open}
      onClose={onClose}
      task={task}
      parentTask={parentTask}
      goals={goals}
      allTasks={allTasks}
      defaultGoalId={defaultGoalId}
      defaultDueDate={defaultDueDate}
    />
  );
}

function TaskFormDialogContent({
  open,
  onClose,
  task,
  parentTask,
  goals,
  allTasks,
  defaultGoalId,
  defaultDueDate,
}: {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  parentTask?: Task | null;
  goals: Goal[];
  allTasks: Task[];
  defaultGoalId?: string | null;
  defaultDueDate?: string | null;
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();

  const isSubtaskCreate = Boolean(parentTask && !task);

  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [completed, setCompleted] = useState(task?.status === "DONE");
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "MEDIUM",
  );
  const [dueDate, setDueDate] = useState(
    task
      ? toDateInputValue(task.dueDate)
      : defaultDueDate
        ? toDateInputValue(defaultDueDate)
        : "",
  );
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    task?.estimatedMinutes !== null && task?.estimatedMinutes !== undefined
      ? String(task.estimatedMinutes)
      : "",
  );
  const [goalId, setGoalId] = useState(
    task?.goalId ?? parentTask?.goalId ?? defaultGoalId ?? "",
  );
  const [milestoneId, setMilestoneId] = useState(
    task?.milestoneId ?? parentTask?.milestoneId ?? "",
  );
  const [parentId, setParentId] = useState(
    task?.parentId ?? parentTask?.id ?? "",
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const selectedGoalQuery = useQuery({
    queryKey: queryKeys.goal(goalId),
    queryFn: () => getGoal(goalId),
    enabled: open && Boolean(goalId),
    staleTime: 30_000,
  });

  const milestones = selectedGoalQuery.data?.milestones ?? [];

  const excludedParentIds = useMemo(() => {
    const ids = new Set<string>();
    if (!task) return ids;
    ids.add(task.id);
    const collect = (item: Task) => {
      for (const child of item.subtasks ?? []) {
        ids.add(child.id);
        collect(child);
      }
    };
    collect(task);
    return ids;
  }, [task]);

  const parentOptions = useMemo(
    () => allTasks.filter((item) => !excludedParentIds.has(item.id)),
    [allTasks, excludedParentIds],
  );

  const mutation = useMutation({
    mutationFn: (payload: TaskPayload) =>
      task ? updateTask(task.id, payload) : createTask(payload),
    onSuccess: async () => {
      await invalidateTaskRelated(queryClient);
      notify(
        task
          ? t("Task updated.")
          : parentTask
            ? t("Subtask created.")
            : t("Task created."),
      );
      onClose();
    },
    onError: (error) => setFormError(getApiErrorMessage(error)),
  });

  const handleGoalChange = (nextGoalId: string) => {
    setGoalId(nextGoalId);
    setMilestoneId("");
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

    let parsedEstimate: number | null = null;
    if (estimatedMinutes.trim() !== "") {
      const value = Number(estimatedMinutes);
      if (
        !Number.isInteger(value) ||
        value < 0 ||
        value > 100_000
      ) {
        errors.estimatedMinutes =
          t("Estimate must be a whole number of minutes (0 or more).");
      } else {
        parsedEstimate = value;
      }
    }

    if (goalId && milestoneId) {
      const selectedMilestone = milestones.find(
        (milestone) => milestone.id === milestoneId,
      );
      // Only validate mismatch once the milestone list for the goal has loaded.
      if (
        selectedGoalQuery.isSuccess &&
        !selectedMilestone
      ) {
        errors.milestone = t("Select a milestone belonging to the chosen goal.");
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});

    const dueDateValue = fromDateInputValue(dueDate);
    const effectiveGoalId = goalId || null;
    const effectiveMilestoneId = milestoneId || null;
    const effectiveParentId = isSubtaskCreate
      ? parentTask!.id
      : parentId || null;

    const nextStatus = completed ? "DONE" : "TODO";
    if (task) {
      mutation.mutate({
        title: trimmedTitle,
        description: description.trim() ? description.trim() : null,
        status: nextStatus,
        priority,
        dueDate: dueDateValue,
        estimatedMinutes: parsedEstimate,
        goalId: effectiveGoalId,
        milestoneId: effectiveMilestoneId,
        parentId: effectiveParentId,
      });
    } else {
      mutation.mutate({
        title: trimmedTitle,
        description: description.trim() ? description.trim() : undefined,
        status: nextStatus,
        priority,
        dueDate: dueDateValue ?? undefined,
        estimatedMinutes: parsedEstimate ?? undefined,
        goalId: effectiveGoalId ?? undefined,
        milestoneId: effectiveMilestoneId ?? undefined,
        parentId: effectiveParentId ?? undefined,
      });
    }
  };

  const dialogTitle = task
    ? task.parentId
      ? t("Edit subtask")
      : t("Edit task")
    : parentTask
      ? `${t("Add subtask to")} "${parentTask.title}"`
      : t("Create task");

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={dialogTitle}
      description={
        parentTask && !task
          ? t("This subtask is created under the selected parent task.")
          : t("Set the task details, schedule date, estimate and optional goal or milestone.")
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
            {task
              ? t("Save changes")
              : parentTask
                ? t("Add subtask")
                : t("Create task")}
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
            placeholder={t("e.g. Draft project outline")}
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
            placeholder={t("Optional details or next steps")}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("Status")} htmlFor={`${formId}-status`}>
            <Select
              id={`${formId}-status`}
              value={completed ? "DONE" : "TODO"}
              onChange={(event) => setCompleted(event.target.value === "DONE")}
            >
              <option value="TODO">{t("Not completed")}</option>
              <option value="DONE">{t("Completed")}</option>
            </Select>
          </FormField>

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
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("Due date")} htmlFor={`${formId}-due`}>
            <Input
              id={`${formId}-due`}
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </FormField>

          <FormField
            label={t("Estimated minutes")}
            htmlFor={`${formId}-estimate`}
            hint={t("Optional whole number, e.g. 90")}
            error={fieldErrors.estimatedMinutes}
          >
            <Input
              id={`${formId}-estimate`}
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={estimatedMinutes}
              onChange={(event) => setEstimatedMinutes(event.target.value)}
              placeholder={t("e.g. 60")}
            />
          </FormField>
        </div>

        {!isSubtaskCreate ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("Goal")} htmlFor={`${formId}-goal`}>
              <Select
                id={`${formId}-goal`}
                value={goalId}
                onChange={(event) => handleGoalChange(event.target.value)}
              >
                <option value="">{t("No goal")}</option>
                {goals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.title}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label={t("Milestone")}
              htmlFor={`${formId}-milestone`}
              hint={
                !goalId
                  ? t("Select a goal first to choose a milestone.")
                  : undefined
              }
              error={fieldErrors.milestone}
            >
              <Select
                id={`${formId}-milestone`}
                value={milestoneId}
                onChange={(event) => setMilestoneId(event.target.value)}
                disabled={!goalId || selectedGoalQuery.isPending}
              >
                <option value="">{t("No milestone")}</option>
                {milestones.map((milestone) => (
                  <option key={milestone.id} value={milestone.id}>
                    {milestone.title}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
        ) : null}

        {!isSubtaskCreate ? (
          <FormField
            label={t("Parent task")}
            htmlFor={`${formId}-parent`}
            hint={t("Leave as top-level task, or choose a parent to make this a subtask.")}
          >
            <Select
              id={`${formId}-parent`}
              value={parentId}
              onChange={(event) => setParentId(event.target.value)}
            >
              <option value="">{t("None (top-level task)")}</option>
              {parentOptions.map((parent) => (
                <option key={parent.id} value={parent.id}>
                  {parent.title}
                </option>
              ))}
            </Select>
          </FormField>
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
