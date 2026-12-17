import { vi } from "vitest";

import { apiFetch } from "@/src/shared/api/api-client";

/**
 * A fake backend for the alerts menu's tests: the template registry, the
 * template apply call (which a test can hold) and the subscription PUT. What
 * a dashboard looks like, and what an apply or a PUT changes, is the test's
 * own, since each file keeps its own server state. The file must mock
 * `@/src/shared/api/api-client` (`vi.mock` is per file).
 */
export interface FakeApi {
  /** The template names the registry lists; assign to change it mid-test. */
  registry: string[];
  /** Holds every template request until the returned `release` runs. */
  holdApply: () => () => void;
}

export function installFakeApi({
  registry,
  wire,
  applyTemplate,
  putSubscription,
}: {
  registry: string[];
  /** The dashboard `id` as a refetch returns it. */
  wire: (id: string) => unknown;
  /** What the backend does to dashboard `id` when `template` is applied. */
  applyTemplate: (id: string, template: string) => void;
  /** What the backend does to dashboard `id` on a subscription PUT. */
  putSubscription: (
    id: string,
    body: { datasets: string[]; channels: string[] }
  ) => void;
}): FakeApi {
  let applyGate: Promise<void> | undefined;
  const api: FakeApi = {
    registry,
    holdApply: () => {
      const gate = Promise.withResolvers<void>();
      applyGate = gate.promise;
      return gate.resolve;
    },
  };
  vi.mocked(apiFetch).mockReset();
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path === "/api/analysis-templates") {
      return new Response(
        JSON.stringify(api.registry.map((name) => ({ name, label: name }))),
        { status: 200 }
      );
    }
    const id = String(path).split("/")[3];
    if (String(path).endsWith("/sections/from-template")) {
      await applyGate;
      const { template } = JSON.parse(String(init?.body)) as {
        template: string;
      };
      applyTemplate(id, template);
      return new Response(
        JSON.stringify({ section_id: "s-new", dashboard: wire(id) }),
        { status: 200 }
      );
    }
    if (init?.method === "PUT") {
      putSubscription(id, JSON.parse(String(init.body)));
    }
    return new Response(JSON.stringify(wire(id)), { status: 200 });
  });
  return api;
}

// The switch's rendered state. happy-dom leaves the hidden input's native
// `checked` flipped by a click even after a rollback, so assert on this.
export const isOn = (input: HTMLElement) =>
  input.closest("label")?.getAttribute("data-state") === "checked";
