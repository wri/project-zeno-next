import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Locale } from "@/src/shared/lib/i18n";
import { formatMonth, formatTimeAgo } from "..";

describe("formatMonth", () => {
  it.each<[Locale, string, string]>([
    ["en", "Dec 2025", "Dec"],
    ["fr", "déc. 2025", "déc."],
    ["zh", "2025年12月", "12月"],
  ])(
    "names a month in %s, with and without its year",
    (locale, long, short) => {
      const month = new Date(2025, 11, 1);
      expect(formatMonth(month, { year: true }, locale)).toBe(long);
      expect(formatMonth(month, { year: false }, locale)).toBe(short);
    }
  );
});

describe("formatTimeAgo", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-06-15T12:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each<[Locale, string]>([
    ["en", "3 days ago"],
    ["fr", "il y a 3 jours"],
    ["zh", "3天前"],
  ])("tells a span of time in %s", (locale, expected) => {
    expect(formatTimeAgo(new Date("2026-06-12T12:00:00Z"), locale)).toBe(
      expected
    );
  });
});
