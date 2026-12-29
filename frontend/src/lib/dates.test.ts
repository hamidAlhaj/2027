import { describe, expect, it } from "vitest";

import {
  elapsedSeconds,
  endOfLocalDayIso,
  formatDateOnly,
  formatElapsed,
  formatHours,
  formatMinutes,
  formatTimeRange,
  fromDateInputValue,
  isPastDateOnly,
  minutesToHoursInput,
  parseDateOnly,
  startOfLocalDayIso,
  toDateInputValue,
} from "./dates";

describe("date-only helpers", () => {
  it("reads the UTC calendar date from a stored timestamp without shifting days", () => {
    const parsed = parseDateOnly("2027-03-01T00:00:00.000Z");

    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2027);
    expect(parsed?.getMonth()).toBe(2);
    expect(parsed?.getDate()).toBe(1);
    expect(formatDateOnly("2027-03-01T00:00:00.000Z")).toBe("Mar 1, 2027");
    expect(toDateInputValue("2027-03-01T00:00:00.000Z")).toBe("2027-03-01");
  });

  it("round-trips date input values as UTC midnight timestamps", () => {
    expect(fromDateInputValue("2027-12-31")).toBe("2027-12-31T00:00:00.000Z");
    expect(fromDateInputValue("   ")).toBeNull();
    expect(toDateInputValue(fromDateInputValue("2027-12-31"))).toBe(
      "2027-12-31",
    );
  });

  it("returns safe fallbacks for missing or invalid values", () => {
    expect(parseDateOnly(null)).toBeNull();
    expect(parseDateOnly("not-a-date")).toBeNull();
    expect(formatDateOnly(null, "No date")).toBe("No date");
    expect(toDateInputValue(undefined)).toBe("");
    expect(isPastDateOnly(null)).toBe(false);
  });
});

describe("time helpers", () => {
  it("formats and converts tracked minutes", () => {
    expect(formatMinutes(0)).toBe("0m");
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(120)).toBe("2h");
    expect(formatMinutes(135)).toBe("2h 15m");
    expect(formatHours(90)).toBe("1.5h");
    expect(formatHours(120)).toBe("2h");
    expect(minutesToHoursInput(90)).toBe("1.5");
    expect(minutesToHoursInput(null)).toBe("");
  });

  it("computes non-negative elapsed time from a timestamp", () => {
    const now = Date.parse("2027-01-01T10:00:30.000Z");

    expect(elapsedSeconds("2027-01-01T10:00:00.000Z", now)).toBe(30);
    expect(elapsedSeconds("2027-01-01T11:00:00.000Z", now)).toBe(0);
    expect(elapsedSeconds("invalid", now)).toBe(0);
    expect(formatElapsed("2027-01-01T08:30:05.000Z", now)).toBe("01:30:25");
  });

  it("formats same-day and cross-day time ranges in local time", () => {
    expect(
      formatTimeRange(
        "2027-01-01T09:00:00.000Z",
        "2027-01-01T10:30:00.000Z",
      ),
    ).toContain("–");
    expect(formatTimeRange("invalid", "invalid")).toBe("Invalid time range");
  });

  it("builds local day boundaries from a date input value", () => {
    const start = startOfLocalDayIso("2027-06-15");
    const end = endOfLocalDayIso("2027-06-15");

    expect(start).not.toBeNull();
    expect(end).not.toBeNull();
    expect(new Date(start!).getDate()).toBe(15);
    expect(new Date(end!).getDate()).toBe(15);
    expect(new Date(start!).getTime()).toBeLessThan(new Date(end!).getTime());
    expect(startOfLocalDayIso("")).toBeNull();
  });
});
