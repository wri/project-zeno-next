import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Button,
  Fieldset,
  Flex,
  Grid,
  IconButton,
  Popover,
  Text,
} from "@chakra-ui/react";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { format } from "date-fns";
import { todayIso } from "@/src/shared/lib/iso-date";
import {
  PLANET_FIRST_MONTH,
  PLANET_STATUS_COPY,
  latestPlanetMonth,
  planetMonthState,
  type PlanetMonthState,
  type PlanetServiceStatus,
} from "../model/planet";
import { EDIT_ADDS_CAPTURE_NOTE } from "../model/status-copy";
import { fetchPlanetStatus } from "../api/planet-status";

const yearOf = (month: string) => Number(month.slice(0, 4));

const FIRST_YEAR = yearOf(PLANET_FIRST_MONTH);

// Said after the name of a month that cannot be picked.
const UNAVAILABLE_SUFFIX: Record<Exclude<PlanetMonthState, "ok">, string> = {
  before_start: ", before Planet imagery began",
  not_published: ", not published yet",
};

// The pressed look of the Sentinel-2 Edit popover's option buttons.
const PRESSED_PROPS = {
  bg: "primary.50",
  color: "primary.700",
  borderColor: "primary.300",
};

/** The months of a year: YYYY-MM, the grid label and the full name. */
function monthsOf(year: number) {
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(year, index, 1);
    return {
      month: format(date, "yyyy-MM"),
      label: format(date, "MMM"),
      name: format(date, "MMMM yyyy"),
    };
  });
}

/**
 * The imagery legend's Edit popover for a Planet capture: a year stepper
 * and a month grid, opening on the live capture's month. Months Planet has
 * not published cannot be picked. "Show imagery" first checks that the
 * tiler can serve Planet imagery (its monthly quota), then adds the month's
 * capture (the old one stays in the captures list); Cancel changes nothing.
 */
export function PlanetMonthPopover(props: {
  /** The live capture's month, YYYY-MM. */
  month: string;
  onApply: (month: string) => void;
  children: ReactNode;
}) {
  const { month, onApply, children } = props;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(month);
  const [year, setYear] = useState(() => yearOf(month));
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<Exclude<
    PlanetServiceStatus,
    "available"
  > | null>(null);
  // The status check in flight. Closing the popover or unmounting it (the
  // live capture is no longer Planet) clears it, so a late answer adds
  // nothing.
  const check = useRef<object | null>(null);
  useEffect(
    () => () => {
      check.current = null;
    },
    []
  );

  const today = todayIso();
  const lastYear = yearOf(latestPlanetMonth(today));

  const changeOpen = (next: boolean) => {
    // Each opening starts from the live capture's month. Not an effect on
    // `month`: the legend rebuilds it on every layer change.
    if (next) {
      setDraft(month);
      setYear(yearOf(month));
      setFailure(null);
    } else {
      check.current = null;
      setChecking(false);
    }
    setOpen(next);
  };

  const confirm = async () => {
    const current = {};
    check.current = current;
    setChecking(true);
    setFailure(null);
    const status = await fetchPlanetStatus();
    if (check.current !== current) return;
    check.current = null;
    setChecking(false);
    if (status === "available") {
      onApply(draft);
      setOpen(false);
    } else {
      setFailure(status);
    }
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(e) => changeOpen(e.open)}
      positioning={{
        placement: "top",
        strategy: "fixed",
        hideWhenDetached: true,
      }}
      size="xs"
      lazyMount
      unmountOnExit
    >
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Positioner>
        <Popover.Content w="290px" aria-label="Edit imagery month">
          <Popover.Arrow>
            <Popover.ArrowTip />
          </Popover.Arrow>
          <Popover.Body display="flex" flexDir="column" gap={3} p={3}>
            {/* Disabled while checking, so the month cannot change under it. */}
            <Fieldset.Root disabled={checking}>
              <Fieldset.Legend
                fontFamily="mono"
                fontSize="10px"
                fontWeight="normal"
                color="#737C94"
                mb="6px"
              >
                MONTH
              </Fieldset.Legend>
              <Flex flexDir="column" gap={2}>
                <Flex alignItems="center" justifyContent="space-between">
                  <IconButton
                    size="xs"
                    variant="outline"
                    minW={7}
                    h={7}
                    aria-label="Previous year"
                    disabled={year <= FIRST_YEAR}
                    onClick={() => setYear((y) => y - 1)}
                  >
                    <CaretLeftIcon />
                  </IconButton>
                  <Text fontSize="sm" fontWeight="semibold" aria-live="polite">
                    {year}
                  </Text>
                  <IconButton
                    size="xs"
                    variant="outline"
                    minW={7}
                    h={7}
                    aria-label="Next year"
                    disabled={year >= lastYear}
                    onClick={() => setYear((y) => y + 1)}
                  >
                    <CaretRightIcon />
                  </IconButton>
                </Flex>
                <Grid templateColumns="repeat(4, minmax(0, 1fr))" gap={1}>
                  {monthsOf(year).map((option) => {
                    const state = planetMonthState(option.month, today);
                    const pressed = option.month === draft;
                    return (
                      <Button
                        key={option.month}
                        size="xs"
                        variant="outline"
                        fontFamily="mono"
                        fontSize="11px"
                        aria-pressed={pressed}
                        aria-label={
                          state === "ok"
                            ? option.name
                            : `${option.name}${UNAVAILABLE_SUFFIX[state]}`
                        }
                        disabled={state !== "ok"}
                        {...(pressed ? PRESSED_PROPS : {})}
                        onClick={() => setDraft(option.month)}
                      >
                        {option.label}
                      </Button>
                    );
                  })}
                </Grid>
              </Flex>
            </Fieldset.Root>
            {failure && (
              <Text fontSize="xs" color="fg.error" role="alert">
                {PLANET_STATUS_COPY[failure]}
              </Text>
            )}
            <Text fontSize="xs" color="fg.muted">
              {EDIT_ADDS_CAPTURE_NOTE}
            </Text>
            <Flex justifyContent="flex-end" gap={2}>
              <Button
                size="xs"
                variant="outline"
                onClick={() => changeOpen(false)}
              >
                Cancel
              </Button>
              <Button
                size="xs"
                colorPalette="primary"
                loading={checking}
                disabled={planetMonthState(draft, today) !== "ok"}
                onClick={() => void confirm()}
              >
                Show imagery
              </Button>
            </Flex>
          </Popover.Body>
        </Popover.Content>
      </Popover.Positioner>
    </Popover.Root>
  );
}
