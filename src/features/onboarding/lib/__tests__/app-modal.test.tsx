import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ChakraProvider,
  Dialog,
  Popover,
  defaultSystem,
  type ChakraProviderProps,
} from "@chakra-ui/react";
import { describe, expect, it, vi } from "vitest";

import { TourPopover } from "../../ui/TourPopover";
import { APP_MODAL_SELECTOR, isAppModalOpen } from "../app-modal";

/** Server-rendered markup (node has no DOM; server rendering needs none). */
const render = (node: ReactNode) =>
  renderToStaticMarkup(
    createElement(
      ChakraProvider,
      { value: defaultSystem } as ChakraProviderProps,
      node
    )
  );

/** The `[name="value"]` parts of the selector. */
const required = [
  ...APP_MODAL_SELECTOR.matchAll(/\[([\w-]+)="([^"]*)"\]/g),
].map(([, name, value]) => [name, value] as const);

/** The opening tags in `html` that the selector matches, as written. */
function matching(html: string): string[] {
  return [...html.matchAll(/<[a-z]+\s[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) =>
      required.every(([name, value]) => tag.includes(` ${name}="${value}"`))
    );
}

describe("APP_MODAL_SELECTOR", () => {
  it("is an open modal dialog: role, aria-modal and data-state", () => {
    expect(APP_MODAL_SELECTOR).toBe(
      '[role="dialog"][aria-modal="true"][data-state="open"]'
    );
    // Only attribute tests, so the matcher below reads the whole selector.
    expect(APP_MODAL_SELECTOR.replace(/\[[^\]]+\]/g, "")).toBe("");
  });

  it("matches an app dialog as Chakra opens it, and not once closed", () => {
    const dialog = (open: boolean) =>
      render(
        <Dialog.Root open={open}>
          <Dialog.Positioner>
            <Dialog.Content>Full screen</Dialog.Content>
          </Dialog.Positioner>
        </Dialog.Root>
      );
    expect(matching(dialog(true))).toHaveLength(1);
    expect(matching(dialog(false))).toEqual([]);
  });

  it("does not match the tour's own card", () => {
    const html = render(
      createElement(TourPopover, {
        visible: true,
        placement: { x: 0, y: 0, side: null, arrowOffset: 0 },
        wide: false,
        docked: false,
        title: "Step",
        body: "Text",
        stepNumber: 1,
        stepCount: 2,
        awaitingAction: false,
        status: null,
        notice: null,
        ctaLabel: "Next",
        showBack: false,
        showSkipStep: false,
        onNext: () => {},
        onSkipStep: () => {},
        onBack: () => {},
        onShowGuide: () => {},
        onClose: () => {},
      })
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="false"');
    expect(matching(html)).toEqual([]);
  });

  it("does not match a popover the page opens (the basemap picker)", () => {
    const html = render(
      <Popover.Root open>
        <Popover.Positioner>
          <Popover.Content>Basemap Style</Popover.Content>
        </Popover.Positioner>
      </Popover.Root>
    );
    expect(html).toContain('data-state="open"');
    expect(matching(html)).toEqual([]);
  });
});

describe("isAppModalOpen", () => {
  it("asks the page for the selector", () => {
    const querySelector = vi.fn((selector: string) =>
      selector === APP_MODAL_SELECTOR ? ({} as Element) : null
    );
    expect(isAppModalOpen({ querySelector })).toBe(true);
    expect(isAppModalOpen({ querySelector: () => null })).toBe(false);
  });
});
