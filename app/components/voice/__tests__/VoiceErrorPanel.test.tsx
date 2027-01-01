// @vitest-environment happy-dom
/**
 * The voice error panel: blocked microphone access keeps the question typed so
 * far, returns to the textarea with "Type instead" and expands this browser's
 * steps to allow access; the other errors keep their retry.
 */
import { ChakraProvider } from "@chakra-ui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import system from "@/src/shared/ui/theme";
import type { VoiceErrorType } from "@/app/hooks/useSpeechInput";
import VoiceErrorPanel from "../VoiceErrorPanel";

const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";

function renderPanel(errorType: VoiceErrorType, draft = "") {
  const onRetry = vi.fn();
  const onDismiss = vi.fn();
  render(
    <ChakraProvider value={system}>
      <VoiceErrorPanel
        errorType={errorType}
        draft={draft}
        onRetry={onRetry}
        onDismiss={onDismiss}
        reducedMotion
      />
    </ChakraProvider>
  );
  return { onRetry, onDismiss };
}

const useBrowser = (userAgent: string) =>
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);

describe("VoiceErrorPanel, microphone access blocked", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("explains the block and keeps the question typed so far", () => {
    renderPanel("denied", "How much tree cover was lost in Pará");
    expect(screen.getByText("Microphone access is blocked")).toBeTruthy();
    expect(
      screen.getByText(/Allow microphone access for this site/)
    ).toBeTruthy();
    expect(
      screen.getByText("How much tree cover was lost in Pará")
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Try again/ })).toBeNull();
  });

  it("returns to the textarea with Type instead", () => {
    const { onDismiss, onRetry } = renderPanel("denied");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("expands Chrome's steps in the panel", () => {
    useBrowser(CHROME);
    renderPanel("denied");
    const howTo = screen.getByRole("button", { name: "How to allow access" });
    expect(howTo.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listitem")).toBeNull();

    fireEvent.click(howTo);

    expect(howTo.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(
      [
        "Select the icon to the left of the address bar.",
        "Turn on Microphone, or set it to Allow.",
        "Reload the page, then try again.",
      ]
    );

    fireEvent.click(howTo);
    expect(screen.queryByRole("listitem")).toBeNull();
  });

  it("names Safari's settings in Safari", () => {
    useBrowser(SAFARI);
    renderPanel("denied");
    fireEvent.click(
      screen.getByRole("button", { name: "How to allow access" })
    );
    expect(screen.getAllByRole("listitem")[0].textContent).toMatch(
      /Safari > Settings for This Website/
    );
  });
});

describe("VoiceErrorPanel, other errors", () => {
  it("retries on no speech", () => {
    const { onRetry } = renderPanel("no-speech");
    expect(screen.getByText("No speech detected")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "How to allow access" })
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
