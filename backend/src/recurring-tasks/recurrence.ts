import { RecurrenceFrequency } from "@prisma/client";

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number;
  weekdays: number[];
  startDate: Date;
  endDate?: Date | null;
}

const MS_PER_DAY = 86400000;

function utcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) /
      MS_PER_DAY,
  );
}

/**
 * Week anchor is Sunday, matching the API weekday numbering
 * Sunday = 0 through Saturday = 6.
 */
function weekIndex(dayNumber: number): number {
  // 1970-01-01 (day 0) was a Thursday; Sunday 1970-01-04 is day 3.
  return Math.floor((dayNumber - 3) / 7);
}

export function generateOccurrenceDates(
  rule: RecurrenceRule,
  rangeStart: Date,
  rangeEnd: Date,
): Date[] {
  const templateStart = rule.startDate;
  const templateEnd = rule.endDate ?? null;

  const start = new Date(
    Math.max(rangeStart.getTime(), templateStart.getTime()),
  );
  const end = templateEnd
    ? new Date(Math.min(rangeEnd.getTime(), templateEnd.getTime()))
    : rangeEnd;

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start > end
  ) {
    return [];
  }

  const startDayNumber = utcDayNumber(templateStart);
  const startWeek = weekIndex(startDayNumber);
  const anchorDay = templateStart.getUTCDate();
  const startMonthIndex =
    templateStart.getUTCFullYear() * 12 + templateStart.getUTCMonth();

  const weekdays =
    rule.weekdays.length > 0 ? rule.weekdays : [templateStart.getUTCDay()];

  const firstDay = utcDayNumber(start);
  const lastDay = utcDayNumber(end);

  const occurrences: Date[] = [];

  for (let dayNumber = firstDay; dayNumber <= lastDay; dayNumber++) {
    const date = new Date(dayNumber * MS_PER_DAY);
    const dayDifference = dayNumber - startDayNumber;
    const monthIndex = date.getUTCFullYear() * 12 + date.getUTCMonth();
    const monthDifference = monthIndex - startMonthIndex;

    let matches = false;

    if (rule.frequency === RecurrenceFrequency.DAILY) {
      matches =
        dayDifference >= 0 &&
        dayDifference % rule.interval === 0;
    }

    if (rule.frequency === RecurrenceFrequency.WEEKLY) {
      const currentWeek = weekIndex(dayNumber);
      const weekDifference = currentWeek - startWeek;

      matches =
        weekDifference >= 0 &&
        weekDifference % rule.interval === 0 &&
        weekdays.includes(date.getUTCDay());
    }

    if (rule.frequency === RecurrenceFrequency.MONTHLY) {
      const lastDayOfMonth = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
      ).getUTCDate();

      // Month-end policy: day 29/30/31 falls back to the last valid day.
      const targetDay = Math.min(anchorDay, lastDayOfMonth);

      matches =
        monthDifference >= 0 &&
        monthDifference % rule.interval === 0 &&
        date.getUTCDate() === targetDay;
    }

    if (matches) {
      occurrences.push(date);
    }
  }

  return occurrences;
}
