// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));
vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));
vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Link: ({ href, ...rest }: { href: string } & React.ComponentProps<"a">) => (
    <a href={href} {...rest} />
  ),
}));
// Scrolling is DOM glue (covered in scrollToSection.test); here it only
// matters whether the menu asks for it.
vi.mock("../scrollToSection", () => ({
  scrollToSectionWhenRendered: vi.fn(),
}));

import { apiFetch } from "@/src/shared/api/api-client";
import { toaster } from "@/src/shared/ui/toaster";
import DashboardAlertsMenu from "../DashboardAlertsMenu";
import DashboardHeader from "../DashboardHeader";
import { dashboardKeys, useDashboard } from "../dashboardQueries";
import { scrollToSectionWhenRendered } from "../scrollToSection";
import { DashboardResponseSchema } from "../../api/schemas";
import { installFakeApi, isOn, type FakeApi } from "./alertsMenuApi";
import {
  FIRES_NRT_MONITORING,
  NRT_MONITORING,
} from "../../lib/analysis-templates";

// The backend's view of the dashboard: what a refetch returns.
type State = {
  email: boolean;
  fires: boolean;
  eligible: boolean;
  firesEligible: boolean;
  /** A concession, which the fire alerts data does not cover. */
  concession: boolean;
};
let server: State;

const PARANA = {
  id: "a1",
  source: "gadm",
  src_id: "BRA.18_1",
  subtype: "state-province",
  name: "Paraná, Brazil",
  position: 0,
};

const wire = (_id?: string) => ({
  id: "d1",
  user_id: "u1",
  name: "My dashboard",
  is_public: false,
  eligible_for_subscription: server.eligible,
  eligibility: {
    integrated_alerts: server.eligible,
    viirs: server.firesEligible,
  },
  created_at: "2020-01-01T00:00:00Z",
  updated_at: "2020-01-01T00:00:00Z",
  aois: [
    server.concession
      ? {
          ...PARANA,
          source: "oil_palm",
          src_id: "7",
          subtype: "oil-palm-concession",
        }
      : PARANA,
  ],
  subscriptions: {
    integrated_alerts: { channels: server.email ? ["email"] : [] },
    viirs: { channels: server.fires ? ["email"] : [] },
  },
});

function Menu() {
  const { data } = useDashboard("d1");
  return data ? <DashboardAlertsMenu dashboard={data} /> : null;
}

function Header() {
  const { data } = useDashboard("d1");
  return data ? <DashboardHeader dashboard={data} isOwner /> : null;
}

function renderMenu(
  state: Partial<State> = {},
  flags = "viirs",
  Surface: () => React.ReactNode = Menu
) {
  server = {
    email: false,
    fires: false,
    eligible: true,
    firesEligible: true,
    concession: false,
    ...state,
  };
  window.history.replaceState({}, "", flags ? `/?ff=${flags}` : "/");
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData(
    dashboardKeys.detail("d1"),
    DashboardResponseSchema.parse(wire())
  );
  render(
    <QueryClientProvider client={queryClient}>
      <ChakraProvider value={defaultSystem}>
        <Surface />
      </ChakraProvider>
    </QueryClientProvider>
  );
  return queryClient;
}

const trigger = () => screen.getByRole("button", { name: /alerts/i });
const open = () => fireEvent.click(trigger());
const integrated = () =>
  screen.findByRole<HTMLInputElement>("checkbox", {
    name: "Integrated alerts",
  });
const fires = () =>
  screen.findByRole<HTMLInputElement>("checkbox", { name: "Fires" });
let api: FakeApi;

beforeEach(() => {
  vi.mocked(toaster.create).mockClear();
  vi.mocked(scrollToSectionWhenRendered).mockClear();
  api = installFakeApi({
    registry: [NRT_MONITORING, FIRES_NRT_MONITORING],
    wire,
    // What the backend does: the section brings the template's alerts
    // chart, which makes the dashboard eligible for that dataset's email.
    applyTemplate: (_id, template) => {
      if (template === FIRES_NRT_MONITORING) server.firesEligible = true;
      else server.eligible = true;
    },
    putSubscription: (_id, body) => {
      const on = body.channels.includes("email");
      if (body.datasets.includes("viirs")) server.fires = on;
      else server.email = on;
    },
  });
});
afterEach(() => window.history.replaceState({}, "", "/"));

const puts = () =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === "PUT")
    .map(([, init]) => JSON.parse(String(init?.body)));

const FIRES_REASON = "Needs a fires chart or map";
const FIRES_ADDED = "Fires monitoring section added";
const ADDED = "Monitoring section added";

const addFires = () =>
  screen.queryByRole("button", { name: "Add fires monitoring section" });
const findAddFires = () =>
  screen.findByRole("button", { name: "Add fires monitoring section" });
const addMonitoring = () =>
  screen.queryByRole<HTMLButtonElement>("button", {
    name: "Add monitoring section",
  });
const adding = () =>
  screen.queryByRole<HTMLButtonElement>("button", { name: "Adding…" });

describe("DashboardAlertsMenu with Fires alerts", () => {
  it("keeps the single email row without the viirs flag", async () => {
    renderMenu({}, "");

    open();

    expect(
      await screen.findByRole("checkbox", { name: "Email alerts" })
    ).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: "Fires" })).toBeNull();
  });

  it("shows Integrated alerts and Fires as separate switches, each with how often it is sent", async () => {
    renderMenu();

    open();

    expect(isOn(await integrated())).toBe(false);
    expect(isOn(await fires())).toBe(false);
    expect(screen.getByText("Sent weekly")).toBeTruthy();
    expect(screen.getByText("Sent daily")).toBeTruthy();
    expect(screen.getByText("Alerts for Paraná, Brazil")).toBeTruthy();
    expect(screen.getByText(/You may get two emails/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Manage all subscriptions" })
    ).toHaveProperty("pathname", "/subscriptions");
  });

  it("turns Fires on for the fires dataset only, leaving Integrated alerts as it was", async () => {
    renderMenu({ email: true });
    open();

    fireEvent.click(await fires());

    await waitFor(() => expect(server.fires).toBe(true));
    expect(puts()).toEqual([{ datasets: ["viirs"], channels: ["email"] }]);
    expect(server.email).toBe(true);
    expect(isOn(await integrated())).toBe(true);
  });

  it("turns Integrated alerts off without touching Fires", async () => {
    renderMenu({ email: true, fires: true });
    open();

    fireEvent.click(await integrated());

    await waitFor(() => expect(server.email).toBe(false));
    expect(puts()).toEqual([{ datasets: ["integrated_alerts"], channels: [] }]);
    expect(server.fires).toBe(true);
  });

  it("undoes the Fires toast for Fires, not Integrated alerts", async () => {
    renderMenu({ email: true });
    open();
    fireEvent.click(await fires());
    await waitFor(() => expect(toaster.create).toHaveBeenCalled());

    const toast = vi.mocked(toaster.create).mock.calls[0][0];
    toast.action?.onClick();

    await waitFor(() => expect(server.fires).toBe(false));
    expect(server.email).toBe(true);
  });

  it.each([
    ["Integrated alerts", "viirs", "Integrated alerts on for Paraná, Brazil"],
    ["Fires", "viirs", "Fire alerts on for Paraná, Brazil"],
    ["Email alerts", "", "Alerts on for Paraná, Brazil"],
  ])(
    "confirms the %s switch (flags: '%s') with the toast %s",
    async (name, flags, title) => {
      renderMenu({}, flags);
      open();

      fireEvent.click(await screen.findByRole("checkbox", { name }));

      await waitFor(() =>
        expect(toaster.create).toHaveBeenCalledWith(
          expect.objectContaining({ type: "success", title })
        )
      );
    }
  );

  it("locks Fires with the reason when the dashboard has no fires chart or map", async () => {
    renderMenu({ firesEligible: false });
    open();

    const switchFires = await fires();

    expect(switchFires.disabled).toBe(true);
    expect(screen.getByText("Needs a fires chart or map")).toBeTruthy();
    expect((await integrated()).disabled).toBe(false);
  });

  it("locks Integrated alerts alone on a dashboard with only a fires chart", async () => {
    renderMenu({ eligible: false });
    open();

    expect((await integrated()).disabled).toBe(true);
    expect((await fires()).disabled).toBe(false);
  });

  it.each([
    [{ email: false, fires: false }, "Get alerts"],
    [{ email: true, fires: false }, "Integrated"],
    [{ email: false, fires: true }, "Fires"],
    [{ email: true, fires: true }, "Integrated + Fires"],
  ])("labels the button for %o as %s", (state, label) => {
    renderMenu(state);

    expect(trigger().textContent).toContain(label);
    if (label !== "Get alerts") {
      expect(trigger().textContent).toContain("Alerts");
    }
  });
});

describe("A dashboard that can't have Fires email yet", () => {
  it("offers the fires monitoring section on a GADM area, beside the reason", async () => {
    renderMenu({ firesEligible: false });
    open();

    expect(await findAddFires()).toBeTruthy();
    expect(screen.getByText(FIRES_REASON)).toBeTruthy();
    // Integrated alerts is unlocked: nothing to add there.
    expect(addMonitoring()).toBeNull();
  });

  it("adds the fires monitoring section from the menu, without scrolling, and unlocks Fires still off", async () => {
    renderMenu({ firesEligible: false });
    open();

    fireEvent.click(await findAddFires());

    const added = await screen.findByText(FIRES_ADDED);
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/dashboards/d1/sections/from-template",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ template: FIRES_NRT_MONITORING, args: {} }),
      })
    );
    // The menu stays open where it is: the new section is not scrolled to.
    expect(scrollToSectionWhenRendered).not.toHaveBeenCalled();
    expect(added.closest('[role="status"]')).toBeTruthy();
    const switchFires = await fires();
    expect(switchFires.disabled).toBe(false);
    expect(isOn(switchFires)).toBe(false);
    expect(screen.queryByText(FIRES_REASON)).toBeNull();
    expect(addFires()).toBeNull();
    expect(puts()).toEqual([]);
  });

  it("moves focus to the unlocked Fires switch when it fell to the page", async () => {
    renderMenu({ firesEligible: false });
    open();
    const add = await findAddFires();

    add.focus();
    fireEvent.click(add);

    await screen.findByText(FIRES_ADDED);
    const switchFires = await fires();
    await waitFor(() => expect(document.activeElement).toBe(switchFires));
  });

  it("keeps each row's add and note to its own template", async () => {
    const release = api.holdApply();
    renderMenu({ eligible: false, firesEligible: false });
    open();
    fireEvent.click(await findAddFires());

    // Only the Fires button reads as adding; Integrated alerts' waits.
    await waitFor(() => expect(adding()?.disabled).toBe(true));
    expect(addMonitoring()?.disabled).toBe(true);

    release();

    await screen.findByText(FIRES_ADDED);
    expect(screen.queryByText(ADDED)).toBeNull();
    expect((await integrated()).disabled).toBe(true);
    await waitFor(() => expect(addMonitoring()?.disabled).toBe(false));

    fireEvent.click(addMonitoring()!);

    await screen.findByText(ADDED);
    expect(screen.getByText(FIRES_ADDED)).toBeTruthy();
    expect((await integrated()).disabled).toBe(false);
  });

  // In these two, Integrated alerts' button shows the registry has loaded, so
  // no Fires button means none is offered, not that it is still to come.
  it.each([
    [
      "on a concession, which the fire alerts data does not cover",
      { concession: true },
      [NRT_MONITORING, FIRES_NRT_MONITORING],
    ],
    [
      "when the template registry lacks the fires template",
      {},
      [NRT_MONITORING],
    ],
  ])(
    "shows the reason alone %s",
    async (_case, state: Partial<State>, registry) => {
      api.registry = registry;
      renderMenu({ eligible: false, firesEligible: false, ...state });
      open();

      await screen.findByRole("button", { name: "Add monitoring section" });

      expect(screen.getByText(FIRES_REASON)).toBeTruthy();
      expect(addFires()).toBeNull();
    }
  );
});

describe("Email turned off by removing the last chart or map", () => {
  const INTEGRATED = {
    title: "Integrated alert emails turned off",
    description:
      "This dashboard no longer has an integrated alerts chart or map, so its integrated alert emails are off. Add one back to turn them on again.",
  };
  const FIRES = {
    title: "Fire alert emails turned off",
    description:
      "This dashboard no longer has a fires chart or map, so its fire alert emails are off. Add one back to turn them on again.",
  };
  const BOTH = {
    title: "Email alerts turned off",
    description:
      "This dashboard no longer has an integrated alerts or fires chart or map, so its email alerts are off. Add one back to turn them on again.",
  };
  const TODAY = {
    title: "Email alerts turned off",
    description:
      "This dashboard no longer has an integrated alerts chart or map, so its email alerts are off. Add one back to turn them on again.",
  };
  const firesGone = { fires: false, firesEligible: false };
  const integratedGone = { email: false, eligible: false };
  const bothOn = { email: true, fires: true };

  it.each<
    [string, string, Partial<State>, Partial<State>, (typeof TODAY)[] | []]
  >([
    ["fires goes", "viirs", bothOn, firesGone, [FIRES]],
    ["integrated goes", "viirs", bothOn, integratedGone, [INTEGRATED]],
    [
      "both go at once",
      "viirs",
      bothOn,
      { ...integratedGone, ...firesGone },
      [BOTH],
    ],
    [
      "both go with only Fires email on",
      "viirs",
      { fires: true },
      { ...integratedGone, ...firesGone },
      [FIRES],
    ],
    ["fires goes with its email off", "viirs", {}, firesGone, []],
    ["fires goes without the flag", "", bothOn, firesGone, []],
    [
      "both go without the flag",
      "",
      bothOn,
      { ...integratedGone, ...firesGone },
      [TODAY],
    ],
  ])("%s (flags: '%s')", async (_case, flags, before, change, expected) => {
    const queryClient = renderMenu(before, flags, Header);

    Object.assign(server, change);
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: dashboardKeys.detail("d1"),
      });
      // The query cache notifies its observers on the next tick.
      await new Promise((resolve) => setTimeout(resolve));
    });

    expect(vi.mocked(toaster.create).mock.calls.map(([t]) => t)).toEqual(
      expected.map((copy) => expect.objectContaining(copy))
    );
  });
});
