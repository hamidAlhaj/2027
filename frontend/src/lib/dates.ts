import { format, isValid, parseISO } from "date-fns";

/**
 * Date-only values are stored by the API as UTC midnight timestamps.
 * These helpers read/write the UTC calendar date so local timezones never
 * shift a due date to a neighboring day.
 */
export function parseDateOnly(value?: string | null): Date | null {
  if (!value) return null;

  const datePart = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);

  if (!match) return null;

  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );

  return isValid(date) ? date : null;
}

export function formatDateOnly(
  value?: string | null,
  fallback = "No date",
): string {
  const date = parseDateOnly(value);
  return date ? format(date, "MMM d, yyyy") : fallback;
}

export function toDateInputValue(value?: string | null): string {
  if (!value) return "";

  const date = parseDateOnly(value);
  return date ? format(date, "yyyy-MM-dd") : "";
}

export function fromDateInputValue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return `${trimmed}T00:00:00.000Z`;
}

export function todayDateOnly(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function isPastDateOnly(value?: string | null): boolean {
  const date = parseDateOnly(value);
  if (!date) return false;

  const today = parseDateOnly(todayDateOnly());
  return today ? date.getTime() < today.getTime() : false;
}

export function isTodayDateOnly(value?: string | null): boolean {
  const date = parseDateOnly(value);
  const today = parseDateOnly(todayDateOnly());
  return Boolean(date && today && date.getTime() === today.getTime());
}

export function formatDateTime(
  value?: string | null,
  fallback = "Not available",
): string {
  if (!value) return fallback;
  const date = parseISO(value);
  return isValid(date) ? format(date, "MMM d, yyyy 'at' h:mm a") : fallback;
}

export function formatTime(value?: string | null): string {
  if (!value) return "";
  const date = parseISO(value);
  return isValid(date) ? format(date, "h:mm a") : "";
}

export function formatTimeRange(startAt: string, endAt: string): string {
  const start = parseISO(startAt);
  const end = parseISO(endAt);

  if (!isValid(start) || !isValid(end)) return "Invalid time range";

  const sameDay = format(start, "yyyy-MM-dd") === format(end, "yyyy-MM-dd");

  return sameDay
    ? `${format(start, "MMM d, yyyy")} · ${format(start, "h:mm a")} – ${format(end, "h:mm a")}`
    : `${format(start, "MMM d, h:mm a")} – ${format(end, "MMM d, h:mm a")}`;
}

export function toDateTimeLocalValue(value?: string | null): string {
  if (!value) return "";
  const date = parseISO(value);
  return isValid(date) ? format(date, "yyyy-MM-dd'T'HH:mm") : "";
}

export function fromDateTimeLocalValue(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return isValid(date) ? date.toISOString() : null;
}

export function toDateTimeLocalFromDate(date: Date): string {
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

export function formatMinutes(minutes?: number | null): string {
  const safeMinutes = Math.max(0, Math.round(minutes ?? 0));
  const hours = Math.floor(safeMinutes / 60);
  const remaining = safeMinutes % 60;

  if (hours === 0) return `${remaining}m`;
  if (remaining === 0) return `${hours}h`;
  return `${hours}h ${remaining}m`;
}

export function formatHours(minutes?: number | null): string {
  const safeMinutes = Math.max(0, minutes ?? 0);
  const hours = safeMinutes / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}

export function minutesToHoursInput(minutes?: number | null): string {
  if (minutes === null || minutes === undefined) return "";
  const hours = minutes / 60;
  const rounded = Math.round(hours * 100) / 100;
  return String(rounded);
}

export function elapsedSeconds(startAt: string, nowMs: number): number {
  const start = parseISO(startAt);
  if (!isValid(start)) return 0;

  return Math.max(0, Math.floor((nowMs - start.getTime()) / 1000));
}

export function formatElapsed(startAt: string, nowMs: number): string {
  const totalSeconds = elapsedSeconds(startAt, nowMs);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function toLocalDateInput(value?: string | null): string {
  if (!value) return "";
  const date = parseISO(value);
  return isValid(date) ? format(date, "yyyy-MM-dd") : "";
}

export function startOfLocalDayIso(dateValue: string): string | null {
  if (!dateValue) return null;
  const date = new Date(`${dateValue}T00:00:00`);
  return isValid(date) ? date.toISOString() : null;
}

export function endOfLocalDayIso(dateValue: string): string | null {
  if (!dateValue) return null;
  const date = new Date(`${dateValue}T23:59:59.999`);
  return isValid(date) ? date.toISOString() : null;
}
