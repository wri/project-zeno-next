import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));

import useChatStore from "../chatStore";
import useInsightStore from "../insightStore";
import useMapStore from "../mapStore";
import type { InsightWidget } from "@/src/entities/insight";

const widget: InsightWidget = {
  id: "i1-chart-0",
  type: "bar",
  title: "Loss",
  description: "",
  data: [],
  xAxis: "x",
  yAxis: "y",
};

/** An empty map and a new conversation. */
function clearMapWorkspace() {
  useMapStore.setState({
    layers: [],
    geoJsonRegistry: [],
    analysisSelection: null,
    selectionMode: undefined,
  });
  useInsightStore.getState().clearInsights();
  useChatStore.setState({ dateRange: null, excludedContextLayerIds: [] });
}

const range = { start: new Date("2018-01-01"), end: new Date("2022-12-31") };

/** A map with a layer, an insight, a pinned date range and an exclusion. */
function fillWorkspace() {
  useMapStore.getState().addLayer({
    id: "dataset-4",
    name: "Tree cover loss",
    type: "raster",
    visible: true,
    datasetId: 4,
    tileUrl: "https://example.com/tcl",
  });
  useInsightStore.getState().addInsights([widget]);
  useChatStore.getState().setDateRange(range);
  useChatStore.getState().excludeLayerFromContext("dataset-4");
}

describe("the map workspace and the conversation", () => {
  beforeEach(() => {
    clearMapWorkspace();
    useChatStore.getState().reset();
  });

  it("keeps the map when the conversation resets", () => {
    fillWorkspace();
    useChatStore.setState({ currentThreadId: "t1" });

    useChatStore.getState().reset();

    expect(useChatStore.getState().currentThreadId).toBeNull();
    expect(useMapStore.getState().layers.map((l) => l.id)).toEqual([
      "dataset-4",
    ]);
    expect(useInsightStore.getState().insights).toHaveLength(1);
    expect(useChatStore.getState().dateRange).toEqual(range);
    expect(useChatStore.getState().excludedContextLayerIds).toEqual([
      "dataset-4",
    ]);
  });

  it("drops chat cards not yet shown when the conversation resets", () => {
    useInsightStore.getState().queueChatBatch([widget]);

    useChatStore.getState().reset();

    expect(useInsightStore.getState().pendingBatch).toEqual([]);
  });
});
