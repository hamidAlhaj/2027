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

export function formatDateOnlyShort(
  value?: string | null,
  fallback = "No date",
): string {
  const date = parseDateOnly(value);
  return date ? format(date, "MMM d") : fallback;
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

export function isValidDateInputValue(value: string): boolean {
  const trimmed = value.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;

  const [year, month, day] = trimmed.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  return (
    isValid(date) &&
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function todayDateOnly(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function shiftDateOnly(value: string, days: number): string {
  if (!isValidDateInputValue(value)) return todayDateOnly();

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day + days);
  return format(date, "yyyy-MM-dd");
}

export function formatPercent(percent?: number | null): string {
  if (percent === null || percent === undefined || Number.isNaN(percent)) {
    return "—";
  }

  const rounded = Math.round(Math.max(0, percent) * 1000) / 1000;
  return `${rounded}%`;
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
  const hours = Math.round((safeMinutes / 60) * 100) / 100;
  return `${hours}h`;
}

export function minutesToHoursInput(minutes?: number | null): string {
  if (minutes === null || minutes === undefined) return "";
  const hours = minutes / 60;
  const rounded = Math.round(hours * 100) / 100;
  return String(rounded);
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function formatCountdownSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function elapsedSeconds(startAt: string, nowMs: number): number {
  const start = parseISO(startAt);
  if (!isValid(start)) return 0;

  return Math.max(0, Math.floor((nowMs - start.getTime()) / 1000));
}

export function toDateInput(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function toTimeInput(date: Date): string {
  return format(date, "HH:mm");
}

export function combineLocalDateTime(
  dateValue: string,
  timeValue: string,
): Date | null {
  if (!isValidDateInputValue(dateValue)) return null;

  const match = /^(\d{2}):(\d{2})$/.exec(timeValue.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;

  const [year, month, day] = dateValue.split("-").map(Number);
  const date = new Date(year, month - 1, day, hours, minutes, 0, 0);

  return isValid(date) &&
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
    ? date
    : null;
}

export function toDateTimeFormValues(value: string): {
  date: string;
  time: string;
} {
  const date = parseISO(value);

  return isValid(date)
    ? { date: format(date, "yyyy-MM-dd"), time: format(date, "HH:mm") }
    : { date: todayDateOnly(), time: "" };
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
