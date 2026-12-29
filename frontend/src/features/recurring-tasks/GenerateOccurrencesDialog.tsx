import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { addDays, format } from "date-fns";

import { Button } from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import {
  formatDateOnly,
  parseDateOnly,
  toDateInputValue,
  todayDateOnly,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateRecurringRelated } from "../../services/api/invalidation";
import { generateRecurringTask } from "../../services/api/recurringTasks";
import type {
  GenerateRecurringResult,
  RecurringTask,
} from "../../types/api";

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

export function GenerateOccurrencesDialog({
  open,
  onClose,
  template,
  describeRule,
}: {
  open: boolean;
  onClose: () => void;
  template: RecurringTask | null;
  describeRule: (template: RecurringTask) => string;
}) {
  if (!open || !template) return null;

  return (
    <GenerateOccurrencesDialogContent
      open={open}
      onClose={onClose}
      template={template}
      describeRule={describeRule}
    />
  );
}

function GenerateOccurrencesDialogContent({
  open,
  onClose,
  template,
  describeRule,
}: {
  open: boolean;
  onClose: () => void;
  template: RecurringTask;
  describeRule: (template: RecurringTask) => string;
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();

  const initialRange = defaultRange(template);
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateRecurringResult | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      if (!template) throw new Error(t("No recurring template selected."));
      return generateRecurringTask(template.id, fromDate, toDate);
    },
    onSuccess: async (data) => {
      setResult(data);
      setFormError(null);
      await invalidateRecurringRelated(queryClient);
      if (data.created > 0) {
        notify(
          `${t("Generated")} ${data.created} ${t("occurrences")}.`,
        );
      } else {
        notify(data.message ? t(data.message) : t("No new occurrences were created."), "info");
      }
    },
    onError: (error) => {
      setFormError(getApiErrorMessage(error));
      setResult(null);
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors: Record<string, string> = {};

    if (!fromDate) {
      errors.from = t("Start date is required.");
    }
    if (!toDate) {
      errors.to = t("End date is required.");
    }

    const from = parseDateOnly(fromDate);
    const to = parseDateOnly(toDate);

    if (from && to) {
      if (to.getTime() < from.getTime()) {
        errors.to = t("End date must be on or after the start date.");
      } else {
        const days =
          Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
        if (days > 366) {
          errors.to = t("Generate a maximum of 366 days per request.");
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    mutation.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={t("Generate occurrences")}
      description={`${t("Create task occurrences for")} "${template.title}" ${t("in a date range.")}`}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {t("Close")}
          </Button>
          <Button type="submit" form={formId} loading={mutation.isPending}>
            {result ? t("Generate again") : t("Generate occurrences")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <dl className="grid gap-3 rounded-lg border border-border bg-surface-muted p-3.5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-text-muted">{t("Pattern")}</dt>
            <dd className="mt-0.5 font-medium text-text-primary">
              {describeRule(template)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">{t("Template range")}</dt>
            <dd className="mt-0.5 font-medium text-text-primary tabular-nums">
              {formatDateOnly(template.startDate)} –{" "}
              {formatDateOnly(template.endDate, t("No end date"))}
            </dd>
          </div>
        </dl>

        <form id={formId} onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={t("From date")}
              htmlFor={`${formId}-from`}
              required
              error={fieldErrors.from}
            >
              <Input
                id={`${formId}-from`}
                type="date"
                value={fromDate}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  setResult(null);
                }}
              />
            </FormField>

            <FormField
              label={t("To date")}
              htmlFor={`${formId}-to`}
              required
              hint={t("Inclusive; max 366 days per request")}
              error={fieldErrors.to}
            >
              <Input
                id={`${formId}-to`}
                type="date"
                value={toDate}
                onChange={(event) => {
                  setToDate(event.target.value);
                  setResult(null);
                }}
              />
            </FormField>
          </div>

          <p className="text-xs text-text-muted">
            {t("Re-running generation is safe: dates that already have an occurrence for this template are skipped. Generated tasks are independent, so editing or completing one never changes the template or its siblings.")}
          </p>

          {formError ? (
            <p
              role="alert"
              className="rounded-lg border border-crimson/30 bg-crimson-soft px-3 py-2 text-sm font-medium text-crimson"
            >
              {formError}
            </p>
          ) : null}

          {result ? (
            <div
              role="status"
              className="rounded-lg border border-brand/30 bg-brand-soft px-4 py-3 text-sm text-text-primary"
            >
              <p className="font-semibold text-brand">
                {result.created > 0
                  ? `Created ${result.created} occurrence${
                      result.created === 1 ? "" : "s"
                    }.`
                  : "No new occurrences created."}
              </p>
              {result.message ? (
                <p className="mt-1 text-text-secondary">{result.message}</p>
              ) : null}
              <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <dt className="text-text-muted">{t("Requested")}</dt>
                  <dd className="font-semibold tabular-nums text-text-primary">
                    {result.requested}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">{t("Created")}</dt>
                  <dd className="font-semibold tabular-nums text-brand">
                    {result.created}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">{t("Skipped (already existed)")}</dt>
                  <dd className="font-semibold tabular-nums text-text-primary">
                    {result.skipped}
                  </dd>
                </div>
              </dl>
            </div>
          ) : null}
        </form>
      </div>
    </Modal>
  );
}
