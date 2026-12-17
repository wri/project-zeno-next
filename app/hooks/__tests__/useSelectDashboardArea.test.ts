// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

import type { CurrentDashboardArea } from "@/src/features/dashboards";

const addPlaceToMap = vi.fn().mockResolvedValue(undefined);
vi.mock("@/app/utils/addPlaceToMap", () => ({
  addPlaceToMap: (...args: unknown[]) => addPlaceToMap(...args),
}));

let area: CurrentDashboardArea | null = null;
vi.mock("@/src/features/dashboards", () => ({
  useCurrentDashboardArea: () => area,
}));

import { useSelectDashboardArea } from "../useSelectDashboardArea";

const para: CurrentDashboardArea = {
  aoiSource: "gadm",
  aoiId: "BRA.14_1",
  subtype: "state-province",
  name: "Pará",
};

describe("useSelectDashboardArea", () => {
  beforeEach(() => {
    addPlaceToMap.mockClear();
    area = null;
  });

  it("selects the dashboard's area once it loads", () => {
    const { rerender } = renderHook(() => useSelectDashboardArea());
    expect(addPlaceToMap).not.toHaveBeenCalled();

    area = para;
    rerender();

    expect(addPlaceToMap).toHaveBeenCalledWith({
      source: "gadm",
      src_id: "BRA.14_1",
      subtype: "state-province",
      name: "Pará",
    });
  });

  it("selects it only once while the area stays the same", () => {
    area = para;
    const { rerender } = renderHook(() => useSelectDashboardArea());
    area = { ...para };
    rerender();

    expect(addPlaceToMap).toHaveBeenCalledTimes(1);
  });
});
