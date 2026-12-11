import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ChakraProvider,
  defaultSystem,
  type ChakraProviderProps,
} from "@chakra-ui/react";
import { describe, expect, it } from "vitest";

import {
  MINIMIZE_LABEL,
  SHOW_GUIDE_LABEL,
  TourPopover,
  type TourPopoverProps,
} from "../TourPopover";

const noop = () => {};
const BASE: TourPopoverProps = {
  visible: true,
  placement: { x: 0, y: 0, side: null, arrowOffset: 0 },
  wide: false,
  docked: false,
  title: "Turn on Tree cover loss",
  body: "Body text",
  stepNumber: 3,
  stepCount: 10,
  awaitingAction: true,
  status: null,
  notice: null,
  ctaLabel: "Next",
  showBack: true,
  showSkipStep: true,
  onNext: noop,
  onSkipStep: noop,
  onBack: noop,
  onShowGuide: noop,
  onClose: noop,
};

const render = (over: Partial<TourPopoverProps>) =>
  renderToStaticMarkup(
    createElement(
      ChakraProvider,
      { value: defaultSystem } as ChakraProviderProps,
      createElement(TourPopover, { ...BASE, ...over })
    )
  );

describe("TourPopover: Minimize", () => {
  it("sits beside Close on a step that lights something", () => {
    const html = render({ onMinimize: noop });
    expect(html).toContain(`aria-label="${MINIMIZE_LABEL}"`);
    expect(html).toContain('aria-label="Close tour"');
    expect(html).toContain("Body text");
  });

  it("is not there on a step without a target (no onMinimize)", () => {
    expect(render({})).not.toContain(`aria-label="${MINIMIZE_LABEL}"`);
  });

  it("gives way to Show the guide once docked, with the text hidden", () => {
    const html = render({ onMinimize: noop, docked: true });
    expect(html).not.toContain(`aria-label="${MINIMIZE_LABEL}"`);
    expect(html).toContain(SHOW_GUIDE_LABEL);
    expect(html).not.toContain("Body text");
  });
});
