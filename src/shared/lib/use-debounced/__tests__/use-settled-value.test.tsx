// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSettledValue } from "../use-settled-value";

const CUSTOM_SETTLE_MS = 400;

describe("useSettledValue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const render = (initial: string | undefined) =>
    renderHook(({ value }) => useSettledValue(value, CUSTOM_SETTLE_MS), {
      initialProps: { value: initial },
    });

  it("follows a value once it has stood still for the settle time", () => {
    const { result, rerender } = render(undefined);
    rerender({ value: "2026-10-07" });
    expect(result.current[0]).toBeUndefined();

    act(() => vi.advanceTimersByTime(CUSTOM_SETTLE_MS - 1));
    expect(result.current[0]).toBeUndefined();
    act(() => vi.advanceTimersByTime(1));
    expect(result.current[0]).toBe("2026-10-07");
  });

  it("waits again for each change on the way", () => {
    const { result, rerender } = render(undefined);
    rerender({ value: "2026-10-03" });
    act(() => vi.advanceTimersByTime(CUSTOM_SETTLE_MS - 100));
    rerender({ value: "2026-10-07" });
    act(() => vi.advanceTimersByTime(CUSTOM_SETTLE_MS - 100));
    expect(result.current[0]).toBeUndefined();

    act(() => vi.advanceTimersByTime(100));
    expect(result.current[0]).toBe("2026-10-07");
  });

  it("settles a value at once through its setter", () => {
    const { result, rerender } = render(undefined);
    act(() => result.current[1]("2026-10-10"));
    rerender({ value: "2026-10-10" });
    expect(result.current[0]).toBe("2026-10-10");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves no timer behind when it unmounts mid-wait", () => {
    const { rerender, unmount } = render(undefined);
    rerender({ value: "2026-10-07" });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
