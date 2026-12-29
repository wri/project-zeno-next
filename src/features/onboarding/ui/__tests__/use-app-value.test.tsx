// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));

import { useAuthStore } from "@/src/entities/session";
import useMapStore from "@/app/store/mapStore";

import { dailyPromptQuota, isMapReady } from "../../api/app-adapter";
import { useAppValue } from "../use-app-value";

afterEach(() => useMapStore.setState({ mapRef: null }));

describe("useAppValue", () => {
  it("re-renders with the new value when the store it reads changes", () => {
    const { result } = renderHook(() => useAppValue(isMapReady));
    expect(result.current).toBe(false);
    act(() => useMapStore.setState({ mapRef: {} as never }));
    expect(result.current).toBe(true);
  });

  it("does not re-render when a change leaves the value the same", () => {
    useAuthStore.setState({ usedPrompts: 0, totalPrompts: 25 });
    let renders = 0;
    const { result } = renderHook(() => {
      renders++;
      return useAppValue(dailyPromptQuota);
    });
    const before = renders;
    act(() => useAuthStore.setState({ usedPrompts: 3 }));
    expect(renders).toBe(before);
    expect(result.current).toBe(25);
  });
});
