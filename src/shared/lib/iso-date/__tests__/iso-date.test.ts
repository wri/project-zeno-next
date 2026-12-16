import { describe, expect, it } from "vitest";

import {
  daysBetweenIso,
  shiftIsoDate,
  todayIso,
  utcInstant,
  weekStartIso,
} from "../iso-date";

describe("shiftIsoDate", () => {
  it("shifts across month, year and leap-day boundaries without a timezone", () => {
    expect(shiftIsoDate("2026-10-16", -2)).toBe("2026-10-14");
    expect(shiftIsoDate("2026-10-01", -1)).toBe("2026-09-30");
    expect(shiftIsoDate("2027-01-01", -1)).toBe("2026-12-31");
    expect(shiftIsoDate("2028-03-01", -1)).toBe("2028-02-29");
    expect(shiftIsoDate("2026-10-16", 0)).toBe("2026-10-16");
    expect(shiftIsoDate("2026-10-16", 29)).toBe("2026-11-14");
  });
});

describe("todayIso", () => {
  it("reads today in UTC", () => {
    expect(todayIso(Date.UTC(2026, 9, 16, 23, 30))).toBe("2026-10-16");
    expect(todayIso(Date.UTC(2026, 9, 16, 0, 5))).toBe("2026-10-16");
  });

  it("defaults to now", () => {
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("daysBetweenIso", () => {
  it("counts whole days across month, year and leap-day boundaries", () => {
    expect(daysBetweenIso("2026-10-16", "2026-10-16")).toBe(0);
    expect(daysBetweenIso("2026-09-30", "2026-10-01")).toBe(1);
    expect(daysBetweenIso("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetweenIso("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetweenIso("2026-10-16", "2026-10-14")).toBe(-2);
  });
});

describe("weekStartIso", () => {
  it("goes back to the Monday of the week", () => {
    // 2026-12-14 is a Monday.
    expect(weekStartIso("2026-12-14")).toBe("2026-12-14");
    expect(weekStartIso("2026-12-16")).toBe("2026-12-14");
    expect(weekStartIso("2026-12-20")).toBe("2026-12-14");
    expect(weekStartIso("2026-12-21")).toBe("2026-12-21");
    // Across a year boundary.
    expect(weekStartIso("2027-01-01")).toBe("2026-12-28");
  });
});

describe("utcInstant", () => {
  it("reads a timestamp with no zone as UTC", () => {
    expect(utcInstant("2026-11-20T14:03:11")).toBe("2026-11-20T14:03:11.000Z");
    expect(utcInstant("2026-11-20T23:59:59")).toBe("2026-11-20T23:59:59.000Z");
    expect(utcInstant("2026-11-20T00:00:00")).toBe("2026-11-20T00:00:00.000Z");
  });

  it("keeps a Z and moves an offset to UTC", () => {
    expect(utcInstant("2026-11-20T14:03:11Z")).toBe("2026-11-20T14:03:11.000Z");
    expect(utcInstant("2026-11-21T01:30:00+02:00")).toBe(
      "2026-11-20T23:30:00.000Z"
    );
  });

  it("cuts microseconds to milliseconds", () => {
    expect(utcInstant("2026-11-20T14:03:11.123456")).toBe(
      "2026-11-20T14:03:11.123Z"
    );
  });
});
