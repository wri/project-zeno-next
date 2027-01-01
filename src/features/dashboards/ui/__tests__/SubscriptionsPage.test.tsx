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
const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => router,
  Link: ({ href, ...rest }: { href: string } & React.ComponentProps<"a">) => (
    <a href={href} {...rest} />
  ),
}));

import { toaster } from "@/src/shared/ui/toaster";
import { apiFetch } from "@/src/shared/api/api-client";
import useAuthStore from "@/app/store/authStore";
import SubscriptionsPage from "../SubscriptionsPage";

type Row = {
  name: string;
  email: boolean;
  eligible: boolean;
  fires?: boolean;
  firesEligible?: boolean;
};
// The backend's view: what a refetch returns.
let server: Record<string, Row> = {};
let failBulkOff = false;

const wire = (id: string) => ({
  id,
  user_id: "u1",
  name: server[id].name,
  is_public: false,
  eligible_for_subscription: server[id].eligible,
  eligibility: {
    integrated_alerts: server[id].eligible,
    viirs: !!server[id].firesEligible,
  },
  created_at: "2020-01-01T00:00:00Z",
  updated_at: "2020-01-01T00:00:00Z",
  aois: [
    {
      id: `${id}-aoi`,
      source: "gadm",
      src_id: "BRA.18_1",
      subtype: "state-province",
      name: server[id].name,
      position: 0,
    },
  ],
  subscriptions: {
    integrated_alerts: { channels: server[id].email ? ["email"] : [] },
    viirs: { channels: server[id].fires ? ["email"] : [] },
  },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function useServer(rows: Record<string, Row>) {
  server = rows;
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    const method = init?.method ?? "GET";
    const url = String(path);
    if (method === "GET" && url === "/api/dashboards") {
      return json(
        200,
        Object.keys(server).map((id) => wire(id))
      );
    }
    if (method === "DELETE" && url === "/api/subscriptions?channel=email") {
      if (failBulkOff) return json(500, { detail: "Boom" });
      const ids = Object.keys(server);
      const datasets = {
        integrated_alerts: ids.filter((id) => server[id].email),
        viirs: ids.filter((id) => server[id].fires),
      };
      ids.forEach((id) => {
        server[id].email = false;
        server[id].fires = false;
      });
      return json(200, {
        dashboard_ids: [
          ...new Set([...datasets.integrated_alerts, ...datasets.viirs]),
        ],
        datasets,
      });
    }
    if (method === "PUT" && url === "/api/subscriptions") {
      const { datasets } = JSON.parse(String(init?.body)) as {
        datasets: { integrated_alerts?: string[]; viirs?: string[] };
      };
      const subscribed = new Set<string>();
      const skipped = new Set<string>();
      for (const id of datasets.integrated_alerts ?? []) {
        if (server[id]?.eligible) {
          server[id].email = true;
          subscribed.add(id);
        } else skipped.add(id);
      }
      for (const id of datasets.viirs ?? []) {
        if (server[id]?.firesEligible) {
          server[id].fires = true;
          subscribed.add(id);
        } else skipped.add(id);
      }
      return json(200, {
        dashboard_ids: [...subscribed],
        datasets,
        skipped: [...skipped],
      });
    }
    const single = url.match(/^\/api\/dashboards\/(.+)\/subscriptions$/);
    if (method === "PUT" && single) {
      const body = JSON.parse(String(init?.body)) as {
        datasets: string[];
        channels: string[];
      };
      const on = body.channels.includes("email");
      if (body.datasets.includes("viirs")) server[single[1]].fires = on;
      else server[single[1]].email = on;
      return json(200, wire(single[1]));
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ChakraProvider value={defaultSystem}>
        <SubscriptionsPage />
      </ChakraProvider>
    </QueryClientProvider>
  );
}

// The rendered state: happy-dom leaves a hidden input's native `checked`
// flipped by a click even after a rollback.
const isOn = (input: HTMLElement) =>
  input.closest("label")?.getAttribute("data-state") === "checked";
const emailSwitch = (name: string) =>
  screen.getByRole("checkbox", { name: `Email alerts for ${name}` });
const firesSwitch = (name: string) =>
  screen.getByRole("checkbox", { name: `Fires email alerts for ${name}` });
const BANNER =
  "All alert emails are off. You'll still see new alerts inside Horizon.";
const turnOffAll = () =>
  screen.getByRole("button", { name: "Turn off all alert emails" });

beforeEach(() => {
  failBulkOff = false;
  vi.mocked(toaster.create).mockClear();
  vi.mocked(apiFetch).mockReset();
  Object.values(router).forEach((fn) => fn.mockClear());
  useAuthStore.setState({ userEmail: "ana@example.org" });
  useServer({
    d1: { name: "Paraná", email: true, eligible: true },
    d2: { name: "Darién", email: true, eligible: true },
    d3: { name: "Chaco", email: false, eligible: true },
    d4: { name: "Coffee farm", email: false, eligible: false },
  });
});

describe("SubscriptionsPage", () => {
  it("lists each dashboard with its area, link and email switch", async () => {
    renderPage();

    const link = await screen.findByRole("link", { name: "Paraná" });
    expect(link.getAttribute("href")).toBe("/dashboards/d1");
    expect(screen.getAllByText("State or province · BRA")).toHaveLength(4);
    expect(isOn(emailSwitch("Paraná"))).toBe(true);
    expect(isOn(emailSwitch("Chaco"))).toBe(false);
    expect(screen.getByText(/ana@example\.org/)).toBeTruthy();
    expect(screen.queryByText("In Horizon")).toBeNull();
  });

  it("disables the switch of a dashboard that cannot have alerts and says why", async () => {
    renderPage();

    await screen.findByRole("link", { name: "Coffee farm" });

    expect((emailSwitch("Coffee farm") as HTMLInputElement).disabled).toBe(
      true
    );
    expect(
      screen.getByText("Needs an integrated alerts chart or map")
    ).toBeTruthy();
  });

  it("saves a switch and keeps it after the refetch", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Chaco" });

    fireEvent.click(emailSwitch("Chaco"));

    await waitFor(() => expect(server.d3.email).toBe(true));
    await waitFor(() => expect(isOn(emailSwitch("Chaco"))).toBe(true));
  });

  it("turns email off for every dashboard in one request and offers Undo", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Paraná" });

    fireEvent.click(turnOffAll());

    await screen.findByText(BANNER);
    const bulkCalls = vi
      .mocked(apiFetch)
      .mock.calls.filter(([, init]) => init?.method === "DELETE");
    expect(bulkCalls).toHaveLength(1);
    await waitFor(() => expect(isOn(emailSwitch("Paraná"))).toBe(false));
    expect(isOn(emailSwitch("Darién"))).toBe(false);
    await waitFor(() =>
      expect((turnOffAll() as HTMLButtonElement).disabled).toBe(true)
    );
  });

  it("restores exactly the dashboards that had email on when the user selects Undo", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Paraná" });
    fireEvent.click(turnOffAll());
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));

    await waitFor(() => expect(isOn(emailSwitch("Paraná"))).toBe(true));
    expect(isOn(emailSwitch("Darién"))).toBe(true);
    expect(isOn(emailSwitch("Chaco"))).toBe(false);
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("leaves every switch alone and shows an error when turning all off fails", async () => {
    failBulkOff = true;
    renderPage();
    await screen.findByRole("link", { name: "Paraná" });

    fireEvent.click(turnOffAll());

    await waitFor(() =>
      expect(toaster.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" })
      )
    );
    expect(isOn(emailSwitch("Paraná"))).toBe(true);
    expect(screen.queryByText(/All alert emails are off/)).toBeNull();
  });

  it("disables the button when no dashboard has email on", async () => {
    useServer({ d1: { name: "Paraná", email: false, eligible: true } });
    renderPage();

    await screen.findByRole("link", { name: "Paraná" });

    expect((turnOffAll() as HTMLButtonElement).disabled).toBe(true);
  });

  it("links to the dashboards when the user has none", async () => {
    useServer({});
    renderPage();

    const link = await screen.findByRole("link", { name: /dashboards/i });

    expect(link.getAttribute("href")).toBe("/dashboards");
  });

  it("goes back to the previous page", async () => {
    window.history.replaceState({ idx: 1 }, "");
    renderPage();
    await screen.findByRole("link", { name: "Paraná" });

    fireEvent.click(screen.getByRole("button", { name: /back/i }));

    expect(router.back).toHaveBeenCalledWith("/dashboards");
  });

  it("keeps the banner and Undo when a second click changes nothing", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Paraná" });
    fireEvent.click(turnOffAll());
    await screen.findByRole("button", { name: "Undo" });
    await waitFor(() =>
      expect((turnOffAll() as HTMLButtonElement).disabled).toBe(true)
    );

    fireEvent.click(turnOffAll());

    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
  });

  it("drops the banner when a row switch changes after turning all off", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Paraná" });
    fireEvent.click(turnOffAll());
    await screen.findByRole("button", { name: "Undo" });
    await waitFor(() =>
      expect(emailSwitch("Paraná")).toHaveProperty("disabled", false)
    );

    fireEvent.click(emailSwitch("Paraná"));

    await waitFor(() =>
      expect(screen.queryByText(/All alert emails are off/)).toBeNull()
    );
  });

  it("says how many dashboards could not be turned back on", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Paraná" });
    fireEvent.click(turnOffAll());
    server.d1.eligible = false;

    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));

    await waitFor(() =>
      expect(toaster.create).toHaveBeenCalledWith(
        expect.objectContaining({
          description: "1 dashboard couldn't be turned back on.",
        })
      )
    );
  });

  it("keeps the page's flags on its links", async () => {
    window.history.replaceState({}, "", "/?ff=email-subscriptions");
    renderPage();

    const link = await screen.findByRole("link", { name: "Paraná" });

    expect(link.getAttribute("href")).toBe(
      "/dashboards/d1?ff=email-subscriptions"
    );
    window.history.replaceState({}, "", "/");
  });
});

describe("SubscriptionsPage with Fires alerts", () => {
  beforeEach(() => {
    useServer({
      d1: {
        name: "Paraná",
        email: true,
        eligible: true,
        fires: true,
        firesEligible: true,
      },
      d2: {
        name: "Darién",
        email: true,
        eligible: true,
        fires: false,
        firesEligible: true,
      },
      d3: {
        name: "Riau",
        email: true,
        eligible: true,
        fires: false,
        firesEligible: false,
      },
      d4: {
        name: "Chaco",
        email: false,
        eligible: false,
        fires: true,
        firesEligible: true,
      },
    });
  });

  const withFlag = (flags: string) =>
    window.history.replaceState({}, "", `/?ff=${flags}`);
  afterEach(() => window.history.replaceState({}, "", "/"));

  it("shows no Fires column or control without the viirs flag", async () => {
    withFlag("email-subscriptions");
    renderPage();

    await screen.findByRole("link", { name: "Paraná" });

    expect(screen.queryByText("Fires")).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /Fires/ })).toBeNull();
    expect(screen.getByText(/Weekly alert email/)).toBeTruthy();
  });

  it("shows a Fires column beside Integrated alerts with each one's frequency", async () => {
    withFlag("email-subscriptions,viirs");
    renderPage();

    await screen.findByRole("link", { name: "Paraná" });

    expect(screen.getByText("Integrated alerts")).toBeTruthy();
    expect(screen.getByText("Weekly email · Mondays")).toBeTruthy();
    expect(screen.getByText("Fires")).toBeTruthy();
    expect(screen.getByText("Daily email")).toBeTruthy();
    expect(screen.getByText(/Fires once a day/)).toBeTruthy();
    expect(isOn(firesSwitch("Paraná"))).toBe(true);
    expect(isOn(firesSwitch("Darién"))).toBe(false);
  });

  it("says Fires is not available, and why, where the dashboard has no fires chart or map", async () => {
    withFlag("email-subscriptions,viirs");
    renderPage();

    await screen.findByRole("link", { name: "Riau" });

    expect(screen.getByText("Needs a fires chart or map")).toBeTruthy();
    expect(
      screen.queryByRole("checkbox", { name: "Fires email alerts for Riau" })
    ).toBeNull();
    // Integrated alerts is unaffected, and Chaco's own reason shows.
    expect(isOn(emailSwitch("Riau"))).toBe(true);
    expect(
      screen.getByText("Needs an integrated alerts chart or map")
    ).toBeTruthy();
  });

  it("turns Fires on and off without touching Integrated alerts", async () => {
    withFlag("email-subscriptions,viirs");
    renderPage();
    await screen.findByRole("link", { name: "Darién" });

    fireEvent.click(firesSwitch("Darién"));

    await waitFor(() => expect(server.d2.fires).toBe(true));
    expect(server.d2.email).toBe(true);
    const puts = vi
      .mocked(apiFetch)
      .mock.calls.filter(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(puts[0][1]?.body))).toEqual({
      datasets: ["viirs"],
      channels: ["email"],
    });
    await waitFor(() => expect(isOn(firesSwitch("Darién"))).toBe(true));
  });

  it("says new alerts, not weekly ones, once every email is off", async () => {
    withFlag("email-subscriptions,viirs");
    renderPage();
    await screen.findByRole("link", { name: "Paraná" });

    fireEvent.click(turnOffAll());

    await screen.findByText(BANNER);
  });

  it("turns off both emails with one request, and Undo restores each dashboard's own", async () => {
    withFlag("email-subscriptions,viirs");
    renderPage();
    await screen.findByRole("link", { name: "Paraná" });

    fireEvent.click(turnOffAll());
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));

    await waitFor(() => expect(isOn(firesSwitch("Paraná"))).toBe(true));
    expect(isOn(emailSwitch("Paraná"))).toBe(true);
    expect(isOn(emailSwitch("Darién"))).toBe(true);
    expect(isOn(firesSwitch("Darién"))).toBe(false);
    expect(server.d4.fires).toBe(true);
  });

  it("keeps Turn off all available while only Fires is on", async () => {
    withFlag("email-subscriptions,viirs");
    useServer({
      d1: {
        name: "Paraná",
        email: false,
        eligible: true,
        fires: true,
        firesEligible: true,
      },
    });
    renderPage();

    await screen.findByRole("link", { name: "Paraná" });

    expect((turnOffAll() as HTMLButtonElement).disabled).toBe(false);
  });
});
