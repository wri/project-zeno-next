// @vitest-environment happy-dom
/**
 * Voice dictation in the chat input, with no feature flag: the mic shows
 * wherever the browser has the Web Speech API; Cancel keeps the draft as it
 * was.
 */
import { ChakraProvider } from "@chakra-ui/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import system from "@/src/shared/ui/theme";

vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/app",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import ChatInput from "../ChatInput";
import { FakeRecognition, sure } from "@/app/hooks/__tests__/fakeRecognition";

function renderInput() {
  return render(
    <ChakraProvider value={system}>
      <ChatInput />
    </ChakraProvider>
  );
}

async function click(el: Element) {
  await act(async () => {
    fireEvent.click(el);
  });
}

const textarea = () =>
  screen.getByRole("textbox", {
    name: "Ask a question",
  }) as HTMLTextAreaElement;
const micButton = () =>
  screen.queryByRole("button", { name: "Start voice input" });

describe("ChatInput voice dictation", () => {
  beforeEach(() => {
    FakeRecognition.reset();
    window.localStorage.clear();
    window.SpeechRecognition =
      FakeRecognition as unknown as SpeechRecognitionConstructor;
  });
  afterEach(() => {
    delete window.SpeechRecognition;
  });

  it("shows the mic without any flag when the browser can dictate", () => {
    renderInput();
    expect(window.location.search).toBe("");
    expect(micButton()).toBeTruthy();
  });

  it("hides the mic when the browser cannot dictate", () => {
    delete window.SpeechRecognition;
    renderInput();
    expect(micButton()).toBeNull();
  });

  it("keeps the draft as it was on Cancel", async () => {
    renderInput();
    fireEvent.change(textarea(), { target: { value: "Forest loss in" } });
    await click(micButton()!);
    expect(screen.getByText("Listening in English (US)")).toBeTruthy();

    act(() => FakeRecognition.latest().hear(sure("Pará since 2015")));
    await click(screen.getByRole("button", { name: "Cancel" }));

    expect(textarea().value).toBe("Forest loss in");
  });
});
