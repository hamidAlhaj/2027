import { RecurrenceFrequency } from "@prisma/client";

import { generateOccurrenceDates } from "../src/recurring-tasks/recurrence";

function isoDates(dates: Date[]) {
  return dates.map((date) => date.toISOString().slice(0, 10));
}

describe("generateOccurrenceDates", () => {
  it("handles daily intervals across a year boundary", () => {
    const dates = generateOccurrenceDates(
      {
        frequency: RecurrenceFrequency.DAILY,
        interval: 2,
        weekdays: [],
        startDate: new Date("2027-12-30T00:00:00.000Z"),
      },
      new Date("2027-12-30T00:00:00.000Z"),
      new Date("2028-01-05T00:00:00.000Z"),
    );

    expect(isoDates(dates)).toEqual([
      "2027-12-30",
      "2028-01-01",
      "2028-01-03",
      "2028-01-05",
    ]);
    expect(dates.every((date) => date.getUTCHours() === 0)).toBe(true);
  });

  it("anchors weekly intervals to Sunday and uses Sunday=0 weekdays", () => {
    const dates = generateOccurrenceDates(
      {
        frequency: RecurrenceFrequency.WEEKLY,
        interval: 2,
        weekdays: [0, 3], // Sunday, Wednesday
        startDate: new Date("2027-01-03T00:00:00.000Z"), // Sunday
      },
      new Date("2027-01-03T00:00:00.000Z"),
      new Date("2027-01-24T00:00:00.000Z"),
    );

    expect(isoDates(dates)).toEqual([
      "2027-01-03",
      "2027-01-06",
      "2027-01-17",
      "2027-01-20",
    ]);
  });

  it("defaults weekly weekday to the template start weekday", () => {
    const dates = generateOccurrenceDates(
      {
        frequency: RecurrenceFrequency.WEEKLY,
        interval: 1,
        weekdays: [],
        startDate: new Date("2027-01-06T00:00:00.000Z"), // Wednesday
      },
      new Date("2027-01-06T00:00:00.000Z"),
      new Date("2027-01-20T00:00:00.000Z"),
    );

    expect(isoDates(dates)).toEqual([
      "2027-01-06",
      "2027-01-13",
      "2027-01-20",
    ]);
  });

  it("uses the last valid day for monthly dates 29/30/31", () => {
    const dates = generateOccurrenceDates(
      {
        frequency: RecurrenceFrequency.MONTHLY,
        interval: 1,
        weekdays: [],
        startDate: new Date("2027-01-31T00:00:00.000Z"),
      },
      new Date("2027-01-31T00:00:00.000Z"),
      new Date("2027-05-31T00:00:00.000Z"),
    );

    expect(isoDates(dates)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
      "2027-05-31",
    ]);
  });

  it("respects monthly intervals and leap-year February", () => {
    const dates = generateOccurrenceDates(
      {
        frequency: RecurrenceFrequency.MONTHLY,
        interval: 2,
        weekdays: [],
        startDate: new Date("2027-12-31T00:00:00.000Z"),
      },
      new Date("2027-12-31T00:00:00.000Z"),
      new Date("2028-08-31T00:00:00.000Z"),
    );

    expect(isoDates(dates)).toEqual([
      "2027-12-31",
      "2028-02-29",
      "2028-04-30",
      "2028-06-30",
      "2028-08-31",
    ]);
  });

  it("clamps occurrences to the template end date and requested range", () => {
    const dates = generateOccurrenceDates(
      {
        frequency: RecurrenceFrequency.DAILY,
        interval: 1,
        weekdays: [],
        startDate: new Date("2027-01-01T00:00:00.000Z"),
        endDate: new Date("2027-01-05T00:00:00.000Z"),
      },
      new Date("2027-01-03T00:00:00.000Z"),
      new Date("2027-01-31T00:00:00.000Z"),
    );

    expect(isoDates(dates)).toEqual([
      "2027-01-03",
      "2027-01-04",
      "2027-01-05",
    ]);
  });
});
