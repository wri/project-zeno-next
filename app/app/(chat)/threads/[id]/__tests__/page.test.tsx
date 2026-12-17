// @vitest-environment happy-dom
/**
 * The thread page loads the conversation into the chat and leaves the map
 * as it is. The default layer is not its job.
 */
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));
vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useParams: () => ({ id: "t2" }),
}));

import SingleThread from "../page";
import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";

describe("SingleThread (/app/threads/:id)", () => {
  beforeEach(() => {
    useMapStore.setState({
      layers: [],
      geoJsonRegistry: [],
      analysisSelection: null,
      selectionMode: undefined,
    });
    useChatStore.getState().reset();
  });

  it("loads another thread and keeps the layers on the map", () => {
    const fetchThread = vi.fn();
    useChatStore.setState({ currentThreadId: "t1", fetchThread });
    useMapStore.getState().addLayer({
      id: "Pará",
      name: "Pará",
      type: "geojson",
      visible: true,
    });

    render(<SingleThread />);

    expect(fetchThread).toHaveBeenCalledWith("t2", expect.anything());
    expect(useMapStore.getState().layers.map((l) => l.id)).toEqual(["Pará"]);
  });

  it("leaves an empty map empty", () => {
    useChatStore.setState({ fetchThread: vi.fn() });

    render(<SingleThread />);

    expect(useMapStore.getState().layers).toEqual([]);
  });
});
