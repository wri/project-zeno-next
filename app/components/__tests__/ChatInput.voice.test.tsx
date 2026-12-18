// @vitest-environment happy-dom
/**
 * Voice dictation in the chat input, with no feature flag: the mic shows
 * wherever the browser has the Web Speech API; Cancel keeps the draft as it
 * was; a transcript committed while it sounded like another language carries
 * a note whose "Redo in another language" removes it and listens again with
 * the language menu open.
 */
import { ChakraProvider } from "@chakra-ui/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import useChatStore from "@/app/store/chatStore";
import system from "@/src/shared/ui/theme";

vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/app",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import ChatInput from "../ChatInput";
import {
  FakeRecognition,
  unclear,
} from "@/app/hooks/__tests__/fakeRecognition";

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

    act(() => FakeRecognition.latest().hear(unclear("Pará since 2015")));
    await click(screen.getByRole("button", { name: "Cancel" }));

    expect(textarea().value).toBe("Forest loss in");
  });

  it("notes a doubtful transcript, and Redo removes it and reopens the language menu", async () => {
    renderInput();
    fireEvent.change(textarea(), { target: { value: "Forest loss in" } });
    await click(micButton()!);
    act(() =>
      FakeRecognition.latest().hear(
        unclear("when to cover to our"),
        unclear(" boria say per the end")
      )
    );
    expect(
      screen.getByText("This doesn't sound like English (US)")
    ).toBeTruthy();

    await click(screen.getByRole("button", { name: "Stop & use" }));

    expect(textarea().value).toBe(
      "Forest loss in when to cover to our boria say per the end"
    );
    expect(
      screen.getByText(
        /This may not have transcribed well \(dictation was in English \(US\)\)\./
      )
    ).toBeTruthy();

    await click(
      screen.getByRole("button", { name: "Redo in another language" })
    );

    expect(screen.getByText("Listening in English (US)")).toBeTruthy();
    expect(screen.getByText("Dictation language")).toBeTruthy();

    await click(screen.getByRole("button", { name: "Cancel" }));
    expect(textarea().value).toBe("Forest loss in");
    expect(
      screen.queryByRole("button", { name: "Redo in another language" })
    ).toBeNull();
  });

  it("drops the note once the draft is edited", async () => {
    renderInput();
    await click(micButton()!);
    act(() =>
      FakeRecognition.latest().hear(
        unclear("when to cover to our"),
        unclear(" boria say per the end")
      )
    );
    await click(screen.getByRole("button", { name: "Stop & use" }));
    expect(
      screen.getByRole("button", { name: "Redo in another language" })
    ).toBeTruthy();

    fireEvent.change(textarea(), { target: { value: "when to cover" } });

    expect(
      screen.queryByRole("button", { name: "Redo in another language" })
    ).toBeNull();
  });

  it("drops the note when the input is written from outside, not through onChange", async () => {
    renderInput();
    await click(micButton()!);
    act(() =>
      FakeRecognition.latest().hear(
        unclear("when to cover to our"),
        unclear(" boria say per the end")
      )
    );
    await click(screen.getByRole("button", { name: "Stop & use" }));
    expect(
      screen.getByRole("button", { name: "Redo in another language" })
    ).toBeTruthy();

    act(() =>
      useChatStore.getState().setDraftPrompt("How much forest is left?")
    );

    expect(textarea().value).toBe("How much forest is left?");
    expect(
      screen.queryByRole("button", { name: "Redo in another language" })
    ).toBeNull();
  });
});
