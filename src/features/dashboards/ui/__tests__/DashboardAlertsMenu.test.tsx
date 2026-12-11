// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

import { toaster } from "@/src/shared/ui/toaster";
import { apiFetch } from "@/src/shared/api/api-client";
import DashboardHeader from "../DashboardHeader";
import { dashboardKeys, useDashboard } from "../dashboardQueries";
import { scrollToSectionWhenRendered } from "../scrollToSection";
import { useApplyAnalysisTemplate } from "../useApplyAnalysisTemplate";
import type { Dashboard } from "../../api/schemas";
import { NRT_MONITORING } from "../../lib/analysis-templates";

// The backend's view of each dashboard: what a refetch returns.
let server: Record<
  string,
  { email: boolean; eligible: boolean; area: boolean }
> = {};
const wire = (id: string) => ({
  id,
  user_id: "u1",
  name: "My dashboard",
  is_public: false,
  eligible_for_subscription: server[id].eligible,
  created_at: "2020-01-01T00:00:00Z",
  updated_at: "2020-01-01T00:00:00Z",
  aois: server[id].area
    ? [
        {
          id: "a1",
          source: "gadm",
          src_id: "BRA.18_1",
          subtype: "state-province",
          name: "Paraná, Brazil",
          position: 0,
        },
      ]
    : [],
  subscriptions: {
    integrated_alerts: { channels: server[id].email ? ["email"] : [] },
  },
});

// The template registry the backend lists: names, or a request that fails
// or never answers.
let registry: string[] | "failed" | "loading" = [NRT_MONITORING];
const registryResponse = (): Promise<Response> => {
  if (registry === "loading") return new Promise(() => {});
  if (registry === "failed") {
    return Promise.resolve(new Response("{}", { status: 500 }));
  }
  return Promise.resolve(
    new Response(
      JSON.stringify(registry.map((name) => ({ name, label: name }))),
      { status: 200 }
    )
  );
};

// Holds every template request until `release` runs.
let applyGate: Promise<void> | undefined;
const holdApply = () => {
  let release: () => void = () => {};
  applyGate = new Promise<void>((resolve) => (release = resolve));
  return () => release();
};

const cached = (
  id: string,
  subscriptions: Dashboard["subscriptions"]
): Dashboard => ({
  ...wire(id),
  description: null,
  sections: [],
  widgets: [],
  subscriptions,
});

function Harness({
  id,
  isOwner,
  pinnedCopy,
}: {
  id: string;
  isOwner: boolean;
  pinnedCopy: boolean;
}) {
  const { data } = useDashboard(id);
  if (!data) return null;
  return (
    <>
      <DashboardHeader dashboard={data} isOwner={isOwner} />
      {pinnedCopy && (
        <DashboardHeader dashboard={data} isOwner={isOwner} condensed />
      )}
    </>
  );
}

/** Another surface applying a template, as the banner and the cards do. */
function OtherSurface({ template }: { template: string }) {
  const apply = useApplyAnalysisTemplate("d1");
  return (
    <button type="button" onClick={() => apply.mutate(template)}>
      Apply {template}
    </button>
  );
}

let queryClient: QueryClient;

function renderHeader({
  email = false,
  eligible = true,
  area = true,
  withSubscriptions = true,
  isOwner = true,
  pinnedCopy = false,
  beside,
}: {
  email?: boolean;
  eligible?: boolean;
  area?: boolean;
  withSubscriptions?: boolean;
  isOwner?: boolean;
  pinnedCopy?: boolean;
  beside?: React.ReactNode;
} = {}) {
  // The server starts where the cache does.
  server = { d1: { email, eligible, area } };
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData(
    dashboardKeys.detail("d1"),
    cached("d1", withSubscriptions ? { emailEnabled: email } : undefined)
  );
  const view = (id: string) => (
    <QueryClientProvider client={queryClient}>
      <ChakraProvider value={defaultSystem}>
        <Harness id={id} isOwner={isOwner} pinnedCopy={pinnedCopy} />
        {beside}
      </ChakraProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(view("d1"));
  return { switchTo: (id: string) => rerender(view(id)) };
}

// What the backend does when the last integrated alerts widget goes, seen
// through the refetch any widget change triggers.
const removeLastAlertsWidget = () => {
  server.d1 = { ...server.d1, email: false, eligible: false };
  return queryClient.invalidateQueries({
    queryKey: dashboardKeys.detail("d1"),
  });
};

const alertsButton = () => screen.queryByRole("button", { name: /alerts/i });

const openPopover = async () => {
  fireEvent.click(alertsButton()!);
  return (await screen.findByRole("checkbox", {
    name: "Email alerts",
  })) as HTMLInputElement;
};

// The switch's rendered state. happy-dom leaves the hidden input's native
// `checked` flipped by a click even after a rollback, so assert on this.
const isOn = (input: HTMLInputElement) =>
  input.closest("label")?.getAttribute("data-state") === "checked";

const expectPut = (channels: string[]) =>
  waitFor(() =>
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/dashboards/d1/subscriptions",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ datasets: ["integrated_alerts"], channels }),
      })
    )
  );

const toasts = () =>
  vi.mocked(toaster.create).mock.calls.map(([toast]) => toast);

const successToasts = () =>
  toasts().filter((toast) => toast.type === "success");

const alertsOnToast = async () => {
  await waitFor(() => expect(successToasts()).toHaveLength(1));
  return successToasts()[0];
};

const emailOffNotice = () =>
  toasts().some((toast) => toast.title === "Email alerts turned off");

const REASON = "Needs an integrated alerts chart or map";
const ADDED = "Monitoring section added";

const addButton = () =>
  screen.queryByRole("button", { name: "Add monitoring section" });

const addingButton = () => screen.queryByRole("button", { name: "Adding…" });

/** The open popover, once a header copy's alerts button opened it. */
const menuOf = async (trigger: HTMLElement) => {
  fireEvent.click(trigger);
  return within(
    await waitFor(() => {
      const open = document.querySelector<HTMLElement>(
        '[role="dialog"][data-state="open"]'
      );
      expect(open).toBeTruthy();
      return open!;
    })
  );
};

const applyRequests = () =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([path]) =>
      String(path).endsWith("/sections/from-template")
    );

beforeEach(() => {
  vi.mocked(toaster.create).mockClear();
  vi.mocked(scrollToSectionWhenRendered).mockClear();
  registry = [NRT_MONITORING];
  applyGate = undefined;
  vi.mocked(apiFetch).mockReset();
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path === "/api/analysis-templates") return registryResponse();
    const id = String(path).split("/")[3];
    if (String(path).endsWith("/sections/from-template")) {
      await applyGate;
      // What the backend does: the section brings an alerts chart, which
      // makes the dashboard eligible; the stored email stays as it was.
      server[id].eligible = true;
      return new Response(
        JSON.stringify({ section_id: "s-new", dashboard: wire(id) }),
        { status: 200 }
      );
    }
    if (init?.method === "PUT") {
      server[id].email = JSON.parse(String(init.body)).channels.includes(
        "email"
      );
    }
    return new Response(JSON.stringify(wire(id)), { status: 200 });
  });
});

describe("DashboardHeader alerts gate", () => {
  it.each([true, false])(
    "shows no alerts control to a non-owner, a superuser included (eligible: %s)",
    (eligible) => {
      renderHeader({ isOwner: false, eligible });
      expect(alertsButton()).toBeNull();
    }
  );

  it("shows Get alerts to the owner of a dashboard that can't have email alerts yet", () => {
    renderHeader({ eligible: false });
    expect(alertsButton()?.textContent).toContain("Get alerts");
  });

  it("shows no alerts control when the backend sent no settings", () => {
    renderHeader({ withSubscriptions: false });
    expect(alertsButton()).toBeNull();
  });
});

describe("DashboardAlertsMenu", () => {
  it("does not show the tooltip after Undo when focus left the button while email was on", async () => {
    renderHeader();
    const email = await openPopover();
    fireEvent.click(email);
    const toast = await alertsOnToast();
    await waitFor(() => expect(alertsButton()?.textContent).toContain("Email"));

    // Escape returns focus to the button with keyboard modality, which asks
    // the tooltip to open while email is on and it is held shut.
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("checkbox", { name: "Email alerts" })
      ).toBeNull()
    );
    fireEvent.keyDown(document.body, { key: "Tab" });
    // The tooltip's focus handler opens on a microtask, so wait for it.
    await act(async () => {
      fireEvent.focus(alertsButton()!);
    });
    fireEvent.blur(alertsButton()!);

    toast.action!.onClick();

    await waitFor(() =>
      expect(alertsButton()?.textContent).toContain("Get alerts")
    );
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("updates the list the subscriptions page reads", async () => {
    renderHeader();
    queryClient.setQueryData(dashboardKeys.all, [
      cached("d1", { emailEnabled: false }),
    ]);
    const email = await openPopover();

    fireEvent.click(email);

    await waitFor(() =>
      expect(
        queryClient.getQueryData<Dashboard[]>(dashboardKeys.all)?.[0]
          .subscriptions
      ).toEqual({ emailEnabled: true })
    );
  });

  it("invites with Get alerts while off, naming the area", async () => {
    renderHeader();
    const button = screen.getByRole("button", {
      name: "Get alerts for Paraná, Brazil",
    });
    expect(button.textContent).toContain("Get alerts");
    expect(button.textContent).not.toContain("Email");
  });

  it("starts off, names the area and shows the myGFW note", async () => {
    renderHeader();

    const email = await openPopover();
    expect(
      screen.getByRole("link", { name: "Manage all subscriptions" })
    ).toHaveProperty("pathname", "/subscriptions");

    expect(isOn(email)).toBe(false);
    expect(email.disabled).toBe(false);
    expect(screen.getByText("Alerts for Paraná, Brazil")).toBeTruthy();
    expect(screen.getByText(/You may get two emails/)).toBeTruthy();
    expect(screen.queryByText(/In Horizon/)).toBeNull();
    // An eligible dashboard's row is as before: nothing to unlock.
    expect(screen.queryByText(REASON)).toBeNull();
    expect(addButton()).toBeNull();
    expect(screen.queryByText(ADDED)).toBeNull();
    expect(apiFetch).not.toHaveBeenCalledWith(
      "/api/analysis-templates",
      expect.anything()
    );
  });

  it("turns email on and keeps it after the refetch", async () => {
    renderHeader();
    const email = await openPopover();

    fireEvent.click(email);

    await expectPut(["email"]);
    await waitFor(() => expect(alertsButton()?.textContent).toContain("Email"));
    expect(alertsButton()?.textContent).toContain("Alerts");
    expect(alertsButton()?.textContent).not.toContain("Get alerts");
    await queryClient.refetchQueries({ queryKey: dashboardKeys.detail("d1") });
    expect(isOn(email)).toBe(true);
  });

  it("confirms alerts on with a toast that links to subscriptions", async () => {
    renderHeader();
    const email = await openPopover();

    fireEvent.click(email);

    const toast = await alertsOnToast();
    expect(toast).toMatchObject({
      type: "success",
      title: "Alerts on for Paraná, Brazil",
      action: { label: "Undo" },
    });
    render(
      <ChakraProvider value={defaultSystem}>{toast.description}</ChakraProvider>
    );
    expect(
      screen.getByRole("link", { name: "Manage subscriptions" })
    ).toHaveProperty("pathname", "/subscriptions");
  });

  it("turns email back off from the toast's Undo, with no second toast", async () => {
    renderHeader();
    fireEvent.click(await openPopover());
    const toast = await alertsOnToast();
    vi.mocked(toaster.create).mockClear();

    toast.action!.onClick();

    await expectPut([]);
    await waitFor(() =>
      expect(alertsButton()?.textContent).toContain("Get alerts")
    );
    expect(toaster.create).not.toHaveBeenCalled();
  });

  it("turns email off", async () => {
    renderHeader({ email: true });
    const email = await openPopover();

    fireEvent.click(email);

    await expectPut([]);
    await waitFor(() => expect(isOn(email)).toBe(false));
    expect(alertsButton()?.textContent).toContain("Get alerts");
    expect(toaster.create).not.toHaveBeenCalled();
  });

  it("rolls the switch back and shows the backend's reason when saving fails", async () => {
    vi.mocked(apiFetch).mockImplementation(async (_path, init) =>
      init?.method === "PUT"
        ? new Response(
            JSON.stringify({ detail: "Dashboard is not eligible" }),
            { status: 409 }
          )
        : new Response(JSON.stringify(wire("d1")), { status: 200 })
    );
    renderHeader();
    const email = await openPopover();

    fireEvent.click(email);

    await waitFor(() =>
      expect(toaster.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Couldn't update alerts",
          description: "Dashboard is not eligible",
          type: "error",
        })
      )
    );
    await waitFor(() => expect(isOn(email)).toBe(false));
    expect(successToasts()).toHaveLength(0);
  });

  it("disables the switch while a save is in flight", async () => {
    let finish: (res: Response) => void = () => {};
    vi.mocked(apiFetch).mockImplementation((_path, init) =>
      init?.method === "PUT"
        ? new Promise<Response>((resolve) => (finish = resolve))
        : Promise.resolve(
            new Response(JSON.stringify(wire("d1")), { status: 200 })
          )
    );
    renderHeader();
    const email = await openPopover();

    fireEvent.click(email);

    await waitFor(() => expect(email.disabled).toBe(true));
    finish(new Response("{}", { status: 200 }));
    await waitFor(() => expect(email.disabled).toBe(false));
  });
});

describe("Email turned off by removing the last integrated alerts widget", () => {
  it("tells the owner, and locks the switch off", async () => {
    renderHeader({ email: true });

    await removeLastAlertsWidget();

    await waitFor(() => expect(emailOffNotice()).toBe(true));
    expect(alertsButton()?.textContent).toContain("Get alerts");
    const email = await openPopover();
    expect(isOn(email)).toBe(false);
    expect(email.disabled).toBe(true);
    expect(screen.getByText(REASON)).toBeTruthy();
  });

  it("says nothing when email was already off", async () => {
    renderHeader({ email: false });

    await removeLastAlertsWidget();

    await waitFor(() =>
      expect(
        queryClient.getQueryData<Dashboard>(dashboardKeys.detail("d1"))
          ?.eligible_for_subscription
      ).toBe(false)
    );
    expect(emailOffNotice()).toBe(false);
  });

  it("says nothing to a superuser looking at someone else's dashboard", async () => {
    renderHeader({ email: true, isOwner: false });

    await removeLastAlertsWidget();

    await waitFor(() =>
      expect(
        queryClient.getQueryData<Dashboard>(dashboardKeys.detail("d1"))
          ?.eligible_for_subscription
      ).toBe(false)
    );
    expect(emailOffNotice()).toBe(false);
  });

  it("says nothing when switching to another dashboard", async () => {
    const { switchTo } = renderHeader({ email: true });
    server.d2 = { email: false, eligible: false, area: true };
    queryClient.setQueryData(
      dashboardKeys.detail("d2"),
      cached("d2", { emailEnabled: false })
    );

    switchTo("d2");

    // d2's own row: locked, since it can't have email.
    expect((await openPopover()).disabled).toBe(true);
    expect(emailOffNotice()).toBe(false);
  });
});

describe("A dashboard that can't have email alerts yet", () => {
  it("locks the switch off, described by the reason", async () => {
    renderHeader({ eligible: false });

    const email = await openPopover();

    expect(isOn(email)).toBe(false);
    expect(email.disabled).toBe(true);
    expect(
      screen.getByRole("checkbox", {
        name: "Email alerts",
        description: REASON,
      })
    ).toBe(email);
  });

  it("keeps the switch off and the button inviting when a stored subscription says on", async () => {
    renderHeader({ eligible: false, email: true });

    expect(alertsButton()?.textContent).toContain("Get alerts");
    expect(alertsButton()?.textContent).not.toContain("Email");
    const email = await openPopover();
    expect(isOn(email)).toBe(false);
    expect(email.disabled).toBe(true);
  });

  it("adds the Near real-time monitoring section from the menu, without scrolling", async () => {
    renderHeader({ eligible: false });
    await openPopover();

    fireEvent.click(
      await screen.findByRole("button", { name: "Add monitoring section" })
    );

    await waitFor(() =>
      expect(apiFetch).toHaveBeenCalledWith(
        "/api/dashboards/d1/sections/from-template",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ template: "nrt-monitoring", args: {} }),
        })
      )
    );
    await screen.findByText(ADDED);
    // The menu stays open where it is: the new section is not scrolled to.
    expect(scrollToSectionWhenRendered).not.toHaveBeenCalled();
  });

  it("unlocks the switch, still off, and says the section was added", async () => {
    renderHeader({ eligible: false });
    const email = await openPopover();

    fireEvent.click(
      await screen.findByRole("button", { name: "Add monitoring section" })
    );

    const added = await screen.findByText(ADDED);
    expect(added.closest('[role="status"]')).toBeTruthy();
    expect(email.disabled).toBe(false);
    expect(isOn(email)).toBe(false);
    expect(screen.queryByText(REASON)).toBeNull();
    expect(addButton()).toBeNull();
    expect(alertsButton()?.textContent).toContain("Get alerts");
    expect(apiFetch).not.toHaveBeenCalledWith(
      "/api/dashboards/d1/subscriptions",
      expect.anything()
    );
  });

  it("moves focus to the unlocked switch when it fell to the page", async () => {
    renderHeader({ eligible: false });
    const email = await openPopover();
    const add = await screen.findByRole("button", {
      name: "Add monitoring section",
    });

    add.focus();
    fireEvent.click(add);

    await screen.findByText(ADDED);
    await waitFor(() => expect(document.activeElement).toBe(email));
  });

  it("leaves focus where the owner moved it while the section was added", async () => {
    const release = holdApply();
    renderHeader({ eligible: false });
    await openPopover();
    fireEvent.click(
      await screen.findByRole("button", { name: "Add monitoring section" })
    );
    const manage = screen.getByRole("link", {
      name: "Manage all subscriptions",
    });
    manage.focus();

    release();

    await screen.findByText(ADDED);
    expect(document.activeElement).toBe(manage);
  });

  it("reads Adding… and holds while the section is added", async () => {
    holdApply();
    renderHeader({ eligible: false });
    await openPopover();

    fireEvent.click(
      await screen.findByRole("button", { name: "Add monitoring section" })
    );

    await waitFor(() =>
      expect((addingButton() as HTMLButtonElement | null)?.disabled).toBe(true)
    );
    expect(applyRequests()).toHaveLength(1);
  });

  it("reads Adding… when another surface, such as the banner, adds the same section", async () => {
    holdApply();
    renderHeader({
      eligible: false,
      beside: <OtherSurface template={NRT_MONITORING} />,
    });
    await openPopover();
    await screen.findByRole("button", { name: "Add monitoring section" });

    fireEvent.click(
      screen.getByRole("button", { name: "Apply nrt-monitoring" })
    );

    await waitFor(() =>
      expect((addingButton() as HTMLButtonElement | null)?.disabled).toBe(true)
    );
  });

  it("holds Add, under its own label, while another template applies", async () => {
    holdApply();
    renderHeader({
      eligible: false,
      beside: <OtherSurface template="post-2020-forest-loss" />,
    });
    await openPopover();
    await screen.findByRole("button", { name: "Add monitoring section" });

    fireEvent.click(
      screen.getByRole("button", { name: "Apply post-2020-forest-loss" })
    );

    await waitFor(() =>
      expect((addButton() as HTMLButtonElement | null)?.disabled).toBe(true)
    );
    expect(addingButton()).toBeNull();
  });

  it("says nothing about a section another surface added, once the dashboard can have email", async () => {
    renderHeader({
      eligible: false,
      beside: <OtherSurface template={NRT_MONITORING} />,
    });
    const email = await openPopover();

    fireEvent.click(
      screen.getByRole("button", { name: "Apply nrt-monitoring" })
    );

    await waitFor(() => expect(email.disabled).toBe(false));
    expect(screen.queryByText(ADDED)).toBeNull();
    expect(screen.queryByText(REASON)).toBeNull();
  });

  it("shows the reason alone on a dashboard without an area", async () => {
    renderHeader({ eligible: false, area: false });

    await openPopover();

    expect(screen.getByText(REASON)).toBeTruthy();
    expect(addButton()).toBeNull();
    expect(apiFetch).not.toHaveBeenCalledWith(
      "/api/analysis-templates",
      expect.anything()
    );
  });

  it.each<[string, typeof registry]>([
    ["while the template registry loads", "loading"],
    ["when the template registry failed", "failed"],
    [
      "when the template registry lacks the template",
      ["post-2020-forest-loss"],
    ],
  ])("shows the reason alone %s", async (_, listed) => {
    registry = listed;
    renderHeader({ eligible: false });

    await openPopover();
    await waitFor(() =>
      expect(apiFetch).toHaveBeenCalledWith(
        "/api/analysis-templates",
        expect.anything()
      )
    );
    await act(async () => {});

    expect(screen.getByText(REASON)).toBeTruthy();
    expect(addButton()).toBeNull();
  });

  it("shows the same add in progress, then done, in the pinned copy of the header", async () => {
    const release = holdApply();
    renderHeader({ eligible: false, pinnedCopy: true });
    const [inPage, pinned] = screen.getAllByRole("button", { name: /alerts/i });
    const inPageMenu = await menuOf(inPage);
    fireEvent.click(
      await inPageMenu.findByRole("button", { name: "Add monitoring section" })
    );
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() =>
      expect(
        document.querySelector('[role="dialog"][data-state="open"]')
      ).toBeNull()
    );

    const pinnedMenu = await menuOf(pinned);

    await waitFor(() =>
      expect(
        (
          pinnedMenu.queryByRole("button", {
            name: "Adding…",
          }) as HTMLButtonElement | null
        )?.disabled
      ).toBe(true)
    );
    release();
    await pinnedMenu.findByText(ADDED);
    expect(
      (
        pinnedMenu.getByRole("checkbox", {
          name: "Email alerts",
        }) as HTMLInputElement
      ).disabled
    ).toBe(false);
    expect(applyRequests()).toHaveLength(1);
  });
});
