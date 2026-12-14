// @vitest-environment happy-dom
/**
 * The /app new-thread page resets the conversation on mount and keeps the
 * map. Only an empty map gets the default layer.
 */
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));
vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import NewThread from "../page";
import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";

describe("NewThread (/app)", () => {
  beforeEach(() => {
    useMapStore.getState().reset();
    useChatStore.getState().reset();
  });

  it("resets the conversation and keeps the layers on the map", () => {
    useMapStore.getState().addLayer({
      id: "Pará",
      name: "Pará",
      type: "geojson",
      visible: true,
    });
    useChatStore.setState({ currentThreadId: "t1" });

    render(<NewThread />);

    expect(useChatStore.getState().currentThreadId).toBeNull();
    expect(useMapStore.getState().layers.map((l) => l.id)).toEqual(["Pará"]);
  });

  it("adds the default dataset layer to an empty map", () => {
    render(<NewThread />);

    expect(
      useMapStore.getState().layers.some((l) => typeof l.datasetId === "number")
    ).toBe(true);
  });
});
