import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Repeat2, RotateCcw } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { TaskPriorityBadge, TaskStatusBadge } from "../../components/ui/EntityBadges";
import { Modal } from "../../components/ui/Modal";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import { formatDateOnly, isPastDateOnly } from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import {
  invalidateRecurringRelated,
  invalidateTaskRelated,
} from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import { getRecurringTask } from "../../services/api/recurringTasks";
import { updateTask } from "../../services/api/tasks";
import type { RecurringTask, Task } from "../../types/api";

export function OccurrencesDialog({
  open,
  onClose,
  template,
}: {
  open: boolean;
  onClose: () => void;
  template: RecurringTask | null;
}) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();

  const detailQuery = useQuery({
    queryKey: queryKeys.recurringTask(template?.id ?? ""),
    queryFn: () => getRecurringTask(template!.id),
    enabled: Boolean(open && template),
  });

  const toggleMutation = useMutation({
    mutationFn: (task: Task) =>
      updateTask(task.id, {
        status: task.status === "DONE" ? "TODO" : "DONE",
      }),
    onSuccess: async () => {
      await Promise.all([
        invalidateTaskRelated(queryClient),
        invalidateRecurringRelated(queryClient),
      ]);
      notify(t("Occurrence updated. The template and other occurrences are unchanged."));
    },
    onError: (error) => {
      notify(getApiErrorMessage(error), "error");
    },
  });

  if (!template) return null;

  const tasks = [...(detailQuery.data?.tasks ?? [])].sort((a, b) => {
    const dateA = a.occurrenceDate ?? a.dueDate ?? "";
    const dateB = b.occurrenceDate ?? b.dueDate ?? "";
    return dateA.localeCompare(dateB) || a.title.localeCompare(b.title);
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${t("Occurrences")} — ${template.title}`}
      description={t("Each occurrence is a normal task. Completing or editing one never changes the template or its siblings.")}
      footer={
        <>
          <Link
            to="/tasks"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-sm font-semibold text-text-primary shadow-sm transition hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg"
          >
            {t("Open Tasks")}
          </Link>
          <Button variant="secondary" onClick={onClose}>
            {t("Close")}
          </Button>
        </>
      }
    >
      {detailQuery.isPending ? (
        <LoadingState label={t("Loading occurrences...")} />
      ) : detailQuery.isError ? (
        <ErrorState
          title={t("Unable to load occurrences")}
          message={getApiErrorMessage(detailQuery.error)}
          onRetry={() => void detailQuery.refetch()}
          isRetrying={detailQuery.isFetching}
        />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={Repeat2}
          title={t("No occurrences generated yet")}
          description={t("Use Generate occurrences to create tasks for this template in a date range.")}
        />
      ) : (
        <ul className="divide-y divide-border">
          {tasks.map((task) => {
            const isDone = task.status === "DONE";
            const isPending =
              toggleMutation.isPending &&
              toggleMutation.variables?.id === task.id;
            const occurrenceDate = task.occurrenceDate ?? task.dueDate;
            const overdue =
              task.status !== "DONE" &&
              task.status !== "CANCELLED" &&
              isPastDateOnly(occurrenceDate);

            return (
              <li
                key={task.id}
                className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`break-words text-sm font-semibold ${
                        isDone
                          ? "text-text-muted line-through"
                          : "text-text-primary"
                      }`}
                    >
                      {task.title}
                    </p>
                    <TaskPriorityBadge priority={task.priority} />
                    <TaskStatusBadge status={task.status} />
                  </div>
                  <p
                    className={`mt-1 text-xs tabular-nums ${
                      overdue
                        ? "font-semibold text-crimson"
                        : "text-text-muted"
                    }`}
                  >
                    {occurrenceDate
                      ? `${t("Occurrence")} ${formatDateOnly(occurrenceDate)}${
                          overdue ? ` · ${t("overdue")}` : ""
                        }`
                      : t("No occurrence date")}
                  </p>
                </div>

                <Button
                  size="sm"
                  variant={isDone ? "secondary" : "primary"}
                  loading={isPending}
                  onClick={() => toggleMutation.mutate(task)}
                  className="self-start sm:self-center"
                >
                  {!isPending ? (
                    isDone ? (
                      <RotateCcw size={14} />
                    ) : (
                      <Check size={14} />
                    )
                  ) : null}
                  {isDone ? t("Reopen") : t("Mark done")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
