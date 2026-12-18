// @vitest-environment happy-dom
/**
 * The dictation language menu: the chip names the language; the first view
 * suggests the current and preferred languages above the other app
 * languages; the full list searches all 39; a choice reports its tag.
 */
import { ChakraProvider } from "@chakra-ui/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import system from "@/src/shared/ui/theme";
import useAuthStore from "@/app/store/authStore";
import VoiceLanguageMenu from "../VoiceLanguageMenu";

function renderMenu(value = "en-US", defaultOpen = false) {
  const onChange = vi.fn();
  render(
    <ChakraProvider value={system}>
      <VoiceLanguageMenu
        value={value}
        onChange={onChange}
        attention={false}
        defaultOpen={defaultOpen}
      />
    </ChakraProvider>
  );
  return { onChange };
}

async function click(el: Element) {
  await act(async () => {
    fireEvent.click(el);
  });
}

/** True when the texts appear in this order in the menu. */
const inOrder = (texts: string[]) =>
  texts
    .map((text) => screen.getByText(text))
    .every(
      (el, i, all) =>
        i === 0 ||
        !!(
          all[i - 1].compareDocumentPosition(el) &
          Node.DOCUMENT_POSITION_FOLLOWING
        )
    );

describe("VoiceLanguageMenu", () => {
  beforeEach(() => {
    useAuthStore.getState().setAuthStatus({
      email: "a@b.c",
      id: "u1",
      hasProfile: true,
      userType: null,
      preferredLanguageCode: "pt",
    });
  });

  it("names the dictation language on the chip", () => {
    renderMenu("pt-BR");
    const chip = screen.getByRole("button", {
      name: "Dictation language: Português (Brasil)",
    });
    expect(chip.textContent).toBe("Português (Brasil)");
    expect(chip.getAttribute("aria-expanded")).toBe("false");
  });

  it("suggests the current and preferred languages above the other app languages", async () => {
    renderMenu();
    await click(
      screen.getByRole("button", { name: "Dictation language: English (US)" })
    );

    expect(screen.getByText("Dictation language")).toBeTruthy();
    expect(screen.getByText("Suggested")).toBeTruthy();
    expect(screen.getByText("Priority languages")).toBeTruthy();
    expect(screen.getByText("Preferred")).toBeTruthy();
    expect(
      inOrder([
        "Suggested",
        "English",
        "Português",
        "Priority languages",
        "Bahasa Indonesia",
        "Español",
        "Français",
        "中文",
      ])
    ).toBe(true);
    const selected = screen.getAllByRole("button", { pressed: true });
    expect(selected.map((b) => b.textContent)).toEqual(["English", "US"]);
  });

  it("reports the tag of a chosen language or variant", async () => {
    const { onChange } = renderMenu("en-US", true);
    await click(screen.getByRole("button", { name: "English (UK)" }));
    expect(onChange).toHaveBeenCalledWith("en-GB");
  });

  it("reports the language in use when it is chosen again, so it is remembered", async () => {
    const { onChange } = renderMenu("en-GB", true);
    await click(screen.getByRole("button", { name: "English", pressed: true }));
    expect(onChange).toHaveBeenCalledWith("en-GB");
  });

  it("searches all languages and comes back", async () => {
    const { onChange } = renderMenu("en-US", true);
    await click(
      screen.getByRole("button", { name: "All languages (39) · Search" })
    );

    const search = screen.getByRole("textbox", { name: "Search 39 languages" });
    expect(screen.getByText("A–Z")).toBeTruthy();

    fireEvent.change(search, { target: { value: "klingon" } });
    expect(screen.getByText("No languages match “klingon”")).toBeTruthy();

    fireEvent.change(search, { target: { value: "german" } });
    await click(screen.getByRole("button", { name: /Deutsch/ }));
    expect(onChange).toHaveBeenCalledWith("de-DE");
  });

  it("goes back to the suggestions from the full list", async () => {
    renderMenu("en-US", true);
    await click(
      screen.getByRole("button", { name: "All languages (39) · Search" })
    );
    await click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Suggested")).toBeTruthy();
  });
});
