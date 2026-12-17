import { useState } from "react";

import type { DateRange } from "@/src/shared/lib/iso-date";
import { useSettledValue } from "@/src/shared/lib/use-debounced";
import type { AlertsListError } from "../api/alerts";

/** A list stays fresh for a few hours: the data moves once a day. */
export const ALERTS_LIST_QUERY = {
  staleTime: 3 * 60 * 60 * 1000,
  // A failed pull is a failed analytics job: retrying it blind would only
  // repeat the wait. The list offers a Retry button instead.
  retry: false,
} as const;

/**
 * How long a custom range must stand before the map redraws for it. A date
 * input commits on every keystroke, and the dates on the way to
 * "01/08/2026" ("01/09/2026", with last month's digits still in place) are
 * complete dates of their own; each would be a tile reload.
 */
export const CUSTOM_SETTLE_MS = 400;

/**
 * The period state both live alert lists share: the list on show, the chip
 * and the custom range, and the range each stands for. `chipRange` turns a
 * chip (and a custom range) into the dates it covers for a list.
 */
export function useAlertsPeriod<List, Preset extends string>(
  query: { data?: List; error: AlertsListError | null },
  initialChip: NoInfer<Preset | "custom">,
  chipRange: (
    chip: Preset | "custom",
    list: List,
    custom?: DateRange
  ) => DateRange
) {
  const [chip, setChip] = useState(initialChip);
  const [custom, setCustom] = useState<DateRange>();
  // The custom range once the typing has paused: the list filters off
  // `custom` at once, the map and any wider fetch follow this one.
  const [settledCustom, settleCustom] = useSettledValue(
    custom,
    CUSTOM_SETTLE_MS
  );

  // The last list that arrived, so the rows the user is reading stay on show
  // while another list loads and when that load fails. Reconciled during
  // render, like the card's rename override.
  const [held, setHeld] = useState<List>();
  if (query.data && query.data !== held) setHeld(query.data);
  const list = query.data ?? held;
  const failure = query.error ?? undefined;

  const range = list ? chipRange(chip, list, custom) : undefined;
  const settledRange = list ? chipRange(chip, list, settledCustom) : undefined;

  const selectChip = (next: Preset | "custom") => {
    if (!list) return;
    // The custom dates open on the period on show, so there is something to
    // adjust from, and nothing new to fetch or draw.
    if (next === "custom" && !custom) {
      const opening = chipRange(chip, list);
      setCustom(opening);
      settleCustom(opening);
    }
    setChip(next);
  };

  // The list pane has already judged the range, so it is taken as it comes.
  const changeCustom = (next: DateRange) => {
    setCustom(next);
    setChip("custom");
  };

  return {
    list,
    failure,
    chip,
    custom,
    settledCustom,
    range,
    settledRange,
    selectChip,
    changeCustom,
  };
}
