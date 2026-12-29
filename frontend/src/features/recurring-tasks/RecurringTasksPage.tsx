import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarPlus,
  ListChecks,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat2,
  Trash2,
} from "lucide-react";

import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { TaskPriorityBadge } from "../../components/ui/EntityBadges";
import { PageHeader } from "../../components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { WEEKDAY_OPTIONS } from "../../lib/constants";
import { formatDateOnly, parseDateOnly } from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateRecurringRelated } from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import {
  deleteRecurringTask,
  getRecurringTasks,
  updateRecurringTask,
} from "../../services/api/recurringTasks";
import type { RecurringTask } from "../../types/api";
import { GenerateOccurrencesDialog } from "./GenerateOccurrencesDialog";
import { OccurrencesDialog } from "./OccurrencesDialog";
import { RecurringTaskFormDialog } from "./RecurringTaskFormDialog";

function describeRule(template: RecurringTask): string {
  const unit =
    template.frequency === "DAILY"
      ? "day"
      : template.frequency === "WEEKLY"
        ? "week"
        : "month";
  const base =
    template.interval === 1
      ? `Every ${unit}`
      : `Every ${template.interval} ${unit}s`;

  if (template.frequency === "WEEKLY") {
    let days = template.weekdays ?? [];
    if (days.length === 0) {
      const start = parseDateOnly(template.startDate);
      if (start) days = [start.getDay()];
    }
    const labels = [...days]
      .sort((a, b) => a - b)
      .map(
        (day) =>
          WEEKDAY_OPTIONS.find((option) => option.value === day)?.short ??
          String(day),
      )
      .join(", ");
    return labels ? `${base} on ${labels}` : base;
  }

  if (template.frequency === "MONTHLY") {
    const start = parseDateOnly(template.startDate);
    return start
      ? `${base} on day ${start.getDate()} (or the last day of shorter months)`
      : base;
  }

  return base;
}

function RecurringTemplateCard({
  template,
  onEdit,
  onDelete,
  onGenerate,
  onViewOccurrences,
  onToggleActive,
  toggling,
}: {
  template: RecurringTask;
  onEdit: () => void;
  onDelete: () => void;
  onGenerate: () => void;
  onViewOccurrences: () => void;
  onToggleActive: () => void;
  toggling: boolean;
}) {
  const occurrenceCount = template._count?.tasks ?? 0;
  const weekdays = template.weekdays ?? [];

  return (
    <article className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={template.isActive ? "success" : "neutral"}>
              {template.isActive ? "Active" : "Paused"}
            </Badge>
            <TaskPriorityBadge priority={template.priority} />
          </div>
          <h3 className="mt-2 break-words text-base font-semibold text-text-primary">
            {template.title}
          </h3>
          {template.description ? (
            <p className="mt-1.5 whitespace-pre-line break-words text-sm text-text-secondary">
              {template.description}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 rounded-lg bg-surface-muted px-2.5 py-1 text-xs font-semibold tabular-nums text-text-secondary">
          {occurrenceCount} occurrence{occurrenceCount === 1 ? "" : "s"}
        </span>
      </div>

      <dl className="mt-4 grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-text-muted">Pattern</dt>
          <dd className="mt-0.5 font-medium text-text-primary">
            {describeRule(template)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-text-muted">Date range</dt>
          <dd className="mt-0.5 font-medium tabular-nums text-text-primary">
            {formatDateOnly(template.startDate)} –{" "}
            {formatDateOnly(template.endDate, "No end date")}
          </dd>
        </div>
        {template.frequency === "WEEKLY" ? (
          <div className="sm:col-span-2">
            <dt className="text-xs text-text-muted">Selected weekdays</dt>
            <dd className="mt-0.5 font-medium text-text-primary">
              {weekdays.length > 0
                ? [...weekdays]
                    .sort((a, b) => a - b)
                    .map(
                      (day) =>
                        WEEKDAY_OPTIONS.find((option) => option.value === day)
                          ?.label ?? day,
                    )
                    .join(", ")
                : "Uses the weekday of the start date"}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button size="sm" onClick={onGenerate} disabled={!template.isActive}>
          <CalendarPlus size={14} />
          Generate occurrences
        </Button>
        <Button size="sm" variant="secondary" onClick={onViewOccurrences}>
          <ListChecks size={14} />
          View occurrences
        </Button>
        <Button size="sm" variant="secondary" onClick={onEdit}>
          <Pencil size={14} />
          Edit
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={onToggleActive}
          loading={toggling}
        >
          {!toggling ? (
            template.isActive ? (
              <Pause size={14} />
            ) : (
              <Play size={14} />
            )
          ) : null}
          {template.isActive ? "Pause" : "Activate"}
        </Button>
        <Button size="sm" variant="dangerGhost" onClick={onDelete}>
          <Trash2 size={14} />
          Delete
        </Button>
      </div>

      {!template.isActive ? (
        <p className="mt-2.5 text-xs text-text-muted">
          Paused templates cannot generate new occurrences. Existing occurrences
          are kept.
        </p>
      ) : null}
    </article>
  );
}

export default function RecurringTasksPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const templatesQuery = useQuery({
    queryKey: queryKeys.recurringTasks,
    queryFn: getRecurringTasks,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<RecurringTask | null>(
    null,
  );
  const [deletingTemplate, setDeletingTemplate] = useState<RecurringTask | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [generatingTemplate, setGeneratingTemplate] =
    useState<RecurringTask | null>(null);
  const [viewingTemplate, setViewingTemplate] = useState<RecurringTask | null>(
    null,
  );

  const toggleMutation = useMutation({
    mutationFn: (template: RecurringTask) =>
      updateRecurringTask(template.id, { isActive: !template.isActive }),
    onSuccess: async (_data, template) => {
      await invalidateRecurringRelated(queryClient);
      notify(
        template.isActive
          ? "Template paused. Generation is disabled until reactivated."
          : "Template activated.",
      );
    },
    onError: async (error) => {
      notify(getApiErrorMessage(error), "error");
      await invalidateRecurringRelated(queryClient);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteRecurringTask(id),
    onSuccess: async () => {
      await invalidateRecurringRelated(queryClient);
      notify("Template deleted. Existing generated tasks were kept.");
      setDeletingTemplate(null);
      setDeleteError(null);
    },
    onError: (error) => setDeleteError(getApiErrorMessage(error)),
  });

  const openCreate = () => {
    setEditingTemplate(null);
    setFormOpen(true);
  };

  const openEdit = (template: RecurringTask) => {
    setEditingTemplate(template);
    setFormOpen(true);
  };

  const templates = templatesQuery.data ?? [];
  const activeCount = templates.filter((template) => template.isActive).length;
  const deletingCount = deletingTemplate?._count?.tasks ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recurring Tasks"
        description="Create repeating task templates, pause or resume them, and generate independent task occurrences for any date range. Re-running generation never duplicates existing dates."
        actions={
          <Button onClick={openCreate}>
            <Plus size={16} />
            Add template
          </Button>
        }
      />

      {templatesQuery.isPending ? (
        <LoadingState label="Loading recurring templates..." />
      ) : templatesQuery.isError ? (
        <ErrorState
          title="Unable to load recurring templates"
          message={getApiErrorMessage(templatesQuery.error)}
          onRetry={() => void templatesQuery.refetch()}
          isRetrying={templatesQuery.isFetching}
        />
      ) : templates.length === 0 ? (
        <EmptyState
          icon={Repeat2}
          title="No recurring templates yet"
          description="Create a daily, weekly or monthly template, then generate occurrences into a date range. Each occurrence becomes an independent task."
          action={
            <Button onClick={openCreate}>
              <Plus size={16} />
              Add template
            </Button>
          }
        />
      ) : (
        <>
          <p className="text-xs text-text-muted tabular-nums">
            {templates.length} template{templates.length === 1 ? "" : "s"} ·{" "}
            {activeCount} active
          </p>
          <div className="grid gap-4 xl:grid-cols-2">
            {templates.map((template) => (
              <RecurringTemplateCard
                key={template.id}
                template={template}
                onEdit={() => openEdit(template)}
                onDelete={() => {
                  setDeleteError(null);
                  setDeletingTemplate(template);
                }}
                onGenerate={() => setGeneratingTemplate(template)}
                onViewOccurrences={() => setViewingTemplate(template)}
                onToggleActive={() => toggleMutation.mutate(template)}
                toggling={
                  toggleMutation.isPending &&
                  toggleMutation.variables?.id === template.id
                }
              />
            ))}
          </div>
        </>
      )}

      <RecurringTaskFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTemplate(null);
        }}
        template={editingTemplate}
      />

      <GenerateOccurrencesDialog
        open={Boolean(generatingTemplate)}
        onClose={() => setGeneratingTemplate(null)}
        template={generatingTemplate}
        describeRule={describeRule}
      />

      <OccurrencesDialog
        open={Boolean(viewingTemplate)}
        onClose={() => setViewingTemplate(null)}
        template={viewingTemplate}
      />

      <ConfirmDialog
        open={Boolean(deletingTemplate)}
        onClose={() => {
          setDeletingTemplate(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (deletingTemplate) deleteMutation.mutate(deletingTemplate.id);
        }}
        title="Delete recurring template"
        description={
          deletingTemplate
            ? `Delete "${deletingTemplate.title}"? Its ${deletingCount} generated task${
                deletingCount === 1 ? "" : "s"
              } will be kept as independent tasks, but will no longer be linked to this template. This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete template"
        isPending={deleteMutation.isPending}
        error={deleteError}
      />
    </div>
  );
}
