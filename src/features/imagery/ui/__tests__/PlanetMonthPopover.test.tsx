// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlanetMonthPopover } from "../PlanetMonthPopover";
import { fetchPlanetStatus } from "../../api/planet-status";
import {
  PLANET_STATUS_COPY,
  type PlanetServiceStatus,
} from "../../model/planet";
import { englishT } from "@/src/shared/lib/i18n";

vi.mock("../../api/planet-status", () => ({ fetchPlanetStatus: vi.fn() }));

// Today, so the latest published month is October 2026.
vi.mock("@/src/shared/lib/iso-date", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/src/shared/lib/iso-date")>()),
  todayIso: () => "2026-12-03",
}));

const status = vi.mocked(fetchPlanetStatus);
let applied: string[];

const button = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;
const isOpen = () =>
  screen.queryByRole("dialog", { name: "Edit imagery month" }) !== null;

async function renderPopover(month = "2026-03") {
  const view = render(
    <ChakraProvider value={defaultSystem}>
      <PlanetMonthPopover
        month={month}
        onApply={(picked) => applied.push(picked)}
      >
        <button type="button">Edit</button>
      </PlanetMonthPopover>
    </ChakraProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  await waitFor(() => button("Show imagery"));
  return view;
}

describe("PlanetMonthPopover", () => {
  beforeEach(() => {
    applied = [];
    status.mockReset();
    // happy-dom has no layout. Give the page and every box a size, or the
    // popover takes its trigger for detached and hides its content
    // (hideWhenDetached).
    const page = document.documentElement;
    vi.spyOn(page, "clientWidth", "get").mockReturnValue(1024);
    vi.spyOn(page, "clientHeight", "get").mockReturnValue(768);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 100, y: 300, width: 40, height: 20 })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens on the live capture's month and year", async () => {
    await renderPopover();

    expect(screen.getByRole("group", { name: "MONTH" })).toBeDefined();
    expect(screen.getByText("2026").getAttribute("aria-live")).toBe("polite");
    expect(button("March 2026").getAttribute("aria-pressed")).toBe("true");
    expect(button("April 2026").getAttribute("aria-pressed")).toBe("false");
    expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /2026/ })).toHaveLength(12);
    expect(button("March 2026").textContent).toBe("Mar");
    expect(
      screen.getByText(englishT("legend.imagery.edit.note"))
    ).toBeDefined();
    expect(button("Cancel")).toBeDefined();
  });

  it("disables the months not published yet and stops at their year", async () => {
    await renderPopover();

    expect(button("October 2026").disabled).toBe(false);
    expect(button("November 2026, not published yet").disabled).toBe(true);
    expect(button("December 2026, not published yet").disabled).toBe(true);
    expect(button("Next year").disabled).toBe(true);
  });

  it("disables the months before Planet imagery began and stops at 2020", async () => {
    await renderPopover();

    for (let i = 0; i < 6; i += 1) fireEvent.click(button("Previous year"));

    expect(screen.getByText("2020")).toBeDefined();
    expect(button("Previous year").disabled).toBe(true);
    expect(button("August 2020, before Planet imagery began").disabled).toBe(
      true
    );
    expect(button("September 2020").disabled).toBe(false);
  });

  it("selects a picked month, in any year", async () => {
    await renderPopover();

    fireEvent.click(button("Previous year"));
    fireEvent.click(button("July 2025"));

    expect(button("July 2025").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button("Next year"));
    expect(button("March 2026").getAttribute("aria-pressed")).toBe("false");
  });

  it("checks Planet, then shows the picked month and closes", async () => {
    status.mockResolvedValue("available");
    await renderPopover();

    fireEvent.click(button("May 2026"));
    fireEvent.click(button("Show imagery"));

    await waitFor(() => expect(applied).toEqual(["2026-05"]));
    expect(status).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(isOpen()).toBe(false));
  });

  it.each(["unavailable", "error"] as const)(
    "says so and adds nothing when Planet is %s",
    async (answer) => {
      status.mockResolvedValue(answer);
      await renderPopover();

      fireEvent.click(button("Show imagery"));

      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toBe(
          englishT(PLANET_STATUS_COPY[answer])
        )
      );
      expect(applied).toEqual([]);
      expect(isOpen()).toBe(true);
    }
  );

  it("adds nothing on Cancel", async () => {
    await renderPopover();

    fireEvent.click(button("May 2026"));
    fireEvent.click(button("Cancel"));

    await waitFor(() => expect(isOpen()).toBe(false));
    expect(status).not.toHaveBeenCalled();
    expect(applied).toEqual([]);
  });

  it("drops the check's answer when the popover closes first", async () => {
    let answer!: (value: PlanetServiceStatus) => void;
    status.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    await renderPopover();

    fireEvent.click(button("Show imagery"));
    fireEvent.click(button("Cancel"));
    await act(async () => answer("available"));

    expect(applied).toEqual([]);
  });

  it("drops the check's answer when the popover unmounts first", async () => {
    let answer!: (value: PlanetServiceStatus) => void;
    status.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    const { unmount } = await renderPopover();

    fireEvent.click(button("Show imagery"));
    unmount();
    await act(async () => answer("available"));

    expect(applied).toEqual([]);
  });
});
