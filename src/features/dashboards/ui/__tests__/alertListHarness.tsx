import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";

import type { DashboardWidget } from "../../api/schemas";
import type { AlertListWidgetProps } from "../alertListWidgetProps";
import { CUSTOM_SETTLE_MS } from "../useAlertsPeriod";

/** The area the dashboard of the alert list widget tests is on. */
export const areaAoi = {
  id: "a1",
  position: 0,
  source: "gadm",
  src_id: "BRA.16.137_2",
  subtype: "district-county",
  name: "Guarapuava",
};

type RenderOptions = Partial<AlertListWidgetProps> & {
  queryClient?: QueryClient;
};

/**
 * Renders a live alert list card (the alerts or the fire alerts one) in a
 * dashboard of one owner, with a QueryClient of its own unless one is given.
 */
export function renderCard(
  Card: ComponentType<AlertListWidgetProps>,
  widget: DashboardWidget,
  {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    }),
    ...props
  }: RenderOptions = {}
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ChakraProvider value={defaultSystem}>
        <Card
          widget={widget}
          areaAoi={areaAoi}
          isOwner
          isDouble
          onArmDrag={() => {}}
          onToggleSize={() => {}}
          onRename={() => {}}
          onRemove={() => {}}
          {...props}
        />
      </ChakraProvider>
    </QueryClientProvider>
  );
}

export const mapPane = () => screen.getByTestId("map-widget");

export const kpi = (name: string) =>
  screen.getByRole("group", { name }).textContent;

/** Opens the Custom dates and returns the start input. */
export async function openCustomStart() {
  fireEvent.click(screen.getByRole("button", { name: "Custom" }));
  return screen.findByLabelText("Custom period start");
}

/** Opens the Custom dates and types `value` into the start date. */
export async function typeCustomStart(value: string) {
  const start = await openCustomStart();
  fireEvent.change(start, { target: { value } });
  return start;
}

/** Waits past the custom range's settle time, with a margin. */
export const pastSettle = () =>
  act(
    () => new Promise((resolve) => setTimeout(resolve, CUSTOM_SETTLE_MS + 150))
  );

/** The cell texts of a table row. */
export const cellsOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);

/** The line a menu item points at with `aria-describedby`. */
export const descriptionOf = (item: HTMLElement) =>
  document.getElementById(item.getAttribute("aria-describedby") ?? "")
    ?.textContent;

/** Renders an alert list pane, a presentational card body, and returns its props. */
export function renderPane<Props extends object>(
  Pane: ComponentType<Props>,
  props: Props
) {
  render(
    <ChakraProvider value={defaultSystem}>
      <Pane {...props} />
    </ChakraProvider>
  );
  return props;
}
