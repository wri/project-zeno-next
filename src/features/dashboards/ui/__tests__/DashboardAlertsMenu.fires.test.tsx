// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

import { apiFetch } from "@/src/shared/api/api-client";
import { toaster } from "@/src/shared/ui/toaster";
import DashboardAlertsMenu from "../DashboardAlertsMenu";
import { dashboardKeys, useDashboard } from "../dashboardQueries";
import { DashboardResponseSchema } from "../../api/schemas";

// The backend's view of the dashboard: what a refetch returns.
type State = {
  email: boolean;
  fires: boolean;
  eligible: boolean;
  firesEligible: boolean;
};
let server: State;

const wire = () => ({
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
    {
      id: "a1",
      source: "gadm",
      src_id: "BRA.18_1",
      subtype: "state-province",
      name: "Paraná, Brazil",
      position: 0,
    },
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

function renderMenu(state: Partial<State> = {}, flags = "viirs") {
  server = {
    email: false,
    fires: false,
    eligible: true,
    firesEligible: true,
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
        <Menu />
      </ChakraProvider>
    </QueryClientProvider>
  );
}

const trigger = () => screen.getByRole("button", { name: /alerts/i });
const open = () => fireEvent.click(trigger());
const integrated = () =>
  screen.findByRole("checkbox", { name: "Integrated alerts" });
const fires = () => screen.findByRole("checkbox", { name: "Fires" });
const isOn = (input: HTMLElement) =>
  input.closest("label")?.getAttribute("data-state") === "checked";

beforeEach(() => {
  vi.mocked(toaster.create).mockClear();
  vi.mocked(apiFetch).mockReset();
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path === "/api/analysis-templates") {
      return new Response("[]", { status: 200 });
    }
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body)) as {
        datasets: string[];
        channels: string[];
      };
      const on = body.channels.includes("email");
      if (body.datasets.includes("viirs")) server.fires = on;
      else server.email = on;
    }
    return new Response(JSON.stringify(wire()), { status: 200 });
  });
});
afterEach(() => window.history.replaceState({}, "", "/"));

const puts = () =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === "PUT")
    .map(([, init]) => JSON.parse(String(init?.body)));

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

  it("locks Fires with the reason when the dashboard has no fires chart or map", async () => {
    renderMenu({ firesEligible: false });
    open();

    const switchFires = await fires();

    expect((switchFires as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText("Needs a fires chart or map")).toBeTruthy();
    expect((await integrated()) as HTMLInputElement).toHaveProperty(
      "disabled",
      false
    );
  });

  it("locks Integrated alerts alone on a dashboard with only a fires chart", async () => {
    renderMenu({ eligible: false });
    open();

    expect(((await integrated()) as HTMLInputElement).disabled).toBe(true);
    expect(((await fires()) as HTMLInputElement).disabled).toBe(false);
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
