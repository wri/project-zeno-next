// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

import type { AOI } from "@/src/entities/aoi";

const addPlaceToMap = vi.fn().mockResolvedValue(undefined);
vi.mock("@/app/utils/addPlaceToMap", () => ({
  addPlaceToMap: (...args: unknown[]) => addPlaceToMap(...args),
}));

let area: AOI | null = null;
vi.mock("@/src/features/dashboards", () => ({
  useCurrentDashboardAoi: () => area,
}));

import { useSelectDashboardArea } from "../useSelectDashboardArea";

const para: AOI = {
  source: "gadm",
  src_id: "BRA.14_1",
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
    rerender();

    expect(addPlaceToMap).toHaveBeenCalledTimes(1);
  });

  it("selects the new area when the dashboard changes", () => {
    area = para;
    const { rerender } = renderHook(() => useSelectDashboardArea());
    const acre: AOI = {
      source: "gadm",
      src_id: "BRA.1_1",
      subtype: "state-province",
      name: "Acre",
    };
    area = acre;
    rerender();

    expect(addPlaceToMap).toHaveBeenCalledTimes(2);
    expect(addPlaceToMap).toHaveBeenLastCalledWith(acre);
  });
});
