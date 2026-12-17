// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The chatStore import chain reaches the Chakra toaster (.tsx) — stub it so the
// test environment can parse the module boundary.
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

// Mock the analysis hook so the component never touches the network; the test
// drives status/error and asserts on the injected run spy.
const { runSpy, analysisState } = vi.hoisted(() => ({
  runSpy: vi.fn(),
  analysisState: {
    status: "idle" as "idle" | "running" | "done" | "error",
    error: null as Error | null,
  },
}));

vi.mock("../use-analysis", () => ({
  useAnalysis: () => ({
    status: analysisState.status,
    error: analysisState.error,
    result: null,
    run: runSpy,
    cancel: vi.fn(),
  }),
}));

import { AnalysisError } from "../../model/analysis-error";
import ViewAnalysisNudge from "../ViewAnalysisNudge";
import useChatStore from "@/app/store/chatStore";
import type { ViewAnalysisSuggestion } from "@/src/entities/chat";

const suggestion: ViewAnalysisSuggestion = {
  area: {
    name: "Pará, Brazil",
    source: "gadm",
    srcId: "BRA.14_1",
    subtype: "adm1",
  },
  datasetId: 4,
  datasetName: "Tree cover loss",
  startDate: "2001-01-01",
  endDate: "2025-12-31",
};

const renderNudge = (ui: ReactElement) =>
  render(<ChakraProvider value={defaultSystem}>{ui}</ChakraProvider>);

describe("ViewAnalysisNudge", () => {
  beforeEach(() => {
    runSpy.mockClear();
    analysisState.status = "idle";
    analysisState.error = null;
    useChatStore.getState().reset();
  });

  it("renders the View Analysis label", () => {
    renderNudge(<ViewAnalysisNudge messageId="m1" suggestion={suggestion} />);

    expect(
      screen.getByRole("button", {
        name: /View Tree cover loss Analysis for Pará, Brazil/i,
      })
    ).toBeTruthy();
  });

  it("accepts the nudge and runs the analysis on click", () => {
    useChatStore.getState().upsertViewAnalysisNudge(suggestion);
    const messageId = useChatStore.getState().messages.at(-1)!.id;

    renderNudge(
      <ViewAnalysisNudge messageId={messageId} suggestion={suggestion} />
    );
    fireEvent.click(screen.getByRole("button"));

    expect(runSpy).toHaveBeenCalledWith({
      area: suggestion.area,
      dataset: { id: 4, name: "Tree cover loss" },
      startDate: "2001-01-01",
      endDate: "2025-12-31",
    });

    const msg = useChatStore
      .getState()
      .messages.find((m) => m.id === messageId);
    expect(msg?.viewAnalysisSuggestion?.accepted).toBe(true);
  });

  it("does not re-run once accepted", () => {
    renderNudge(
      <ViewAnalysisNudge
        messageId="m1"
        suggestion={{ ...suggestion, accepted: true }}
      />
    );
    fireEvent.click(screen.getByRole("button"));

    expect(runSpy).not.toHaveBeenCalled();
  });

  it("signals progress while running", () => {
    analysisState.status = "running";
    renderNudge(<ViewAnalysisNudge messageId="m1" suggestion={suggestion} />);

    expect(
      screen.getByText(/Loading chart data for "Pará, Brazil"/)
    ).toBeTruthy();
  });

  it("shows the message of a failure the app knows", () => {
    analysisState.status = "error";
    analysisState.error = new AnalysisError("analysis.run.startFailed");
    renderNudge(<ViewAnalysisNudge messageId="m1" suggestion={suggestion} />);

    expect(
      screen.getByText("Unable to start the analysis. Please try again.")
    ).toBeTruthy();
  });

  it("shows a plain message for any other failure, not the raw error", () => {
    analysisState.status = "error";
    analysisState.error = new TypeError("Failed to fetch");
    renderNudge(<ViewAnalysisNudge messageId="m1" suggestion={suggestion} />);

    expect(
      screen.getByText("The analysis couldn't be completed. Please try again.")
    ).toBeTruthy();
  });
});
