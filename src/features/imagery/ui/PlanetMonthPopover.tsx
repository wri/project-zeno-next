import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Button,
  Fieldset,
  Flex,
  Grid,
  IconButton,
  Text,
} from "@chakra-ui/react";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { format } from "date-fns";
import { todayIso } from "@/src/shared/lib/iso-date";
import { useTranslation, type MessageKey } from "@/src/shared/lib/i18n";
import {
  PLANET_FIRST_MONTH,
  PLANET_STATUS_COPY,
  latestPlanetMonth,
  planetMonthState,
  type PlanetMonthState,
  type PlanetStatusFailure,
} from "../model/planet";
import { fetchPlanetStatus } from "../api/planet-status";
import {
  EditCapturePopover,
  FIELD_LABEL_PROPS,
  PRESSED_OPTION_PROPS,
} from "./EditCapturePopover";

const yearOf = (month: string) => Number(month.slice(0, 4));

const FIRST_YEAR = yearOf(PLANET_FIRST_MONTH);

// How a month that cannot be picked is named.
const UNAVAILABLE_LABEL: Record<Exclude<PlanetMonthState, "ok">, MessageKey> = {
  before_start: "legend.imagery.edit.month.beforeStart",
  not_published: "legend.imagery.edit.month.notPublished",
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
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(month);
  const [year, setYear] = useState(() => yearOf(month));
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<PlanetStatusFailure | null>(null);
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
    <EditCapturePopover
      open={open}
      onOpenChange={changeOpen}
      label={t("legend.imagery.edit.planet")}
      trigger={children}
      applyLoading={checking}
      applyDisabled={planetMonthState(draft, today) !== "ok"}
      onApply={() => void confirm()}
    >
      {/* Disabled while checking, so the month cannot change under it. */}
      <Fieldset.Root disabled={checking}>
        <Fieldset.Legend {...FIELD_LABEL_PROPS} fontWeight="normal">
          {t("legend.imagery.edit.month")}
        </Fieldset.Legend>
        <Flex flexDir="column" gap={2}>
          <Flex alignItems="center" justifyContent="space-between">
            <IconButton
              size="xs"
              variant="outline"
              minW={7}
              h={7}
              aria-label={t("legend.imagery.edit.previousYear")}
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
              aria-label={t("legend.imagery.edit.nextYear")}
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
                      : t(UNAVAILABLE_LABEL[state], { month: option.name })
                  }
                  disabled={state !== "ok"}
                  {...(pressed ? PRESSED_OPTION_PROPS : {})}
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
          {t(PLANET_STATUS_COPY[failure])}
        </Text>
      )}
    </EditCapturePopover>
  );
}
