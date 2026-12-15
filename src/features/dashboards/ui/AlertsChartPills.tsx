import { Button, Flex } from "@chakra-ui/react";

import { useTranslation, type MessageKey } from "@/src/shared/lib/i18n";

import type { DateRange } from "@/src/shared/lib/iso-date";
import type { AlertsChartPill } from "../lib/alertsChart";
import { CustomPeriodPill, pillProps } from "./PeriodPills";

/**
 * The period pills above the alerts chart of a Near real-time monitoring
 * section (PZB-1566): Last 30 days, Last 2 weeks, Last week, each to the
 * latest alert date, and Custom, within the chart's 30 days. The container
 * trims the stored rows to the pill's range (`alertsChartRange`); nothing
 * is fetched.
 *
 * The fire alerts list shares them with its own presets, under its own group
 * name, held disabled until its first list arrives.
 */
export default function AlertsChartPills<Pill extends AlertsChartPill>({
  pill,
  period,
  custom,
  presets,
  labelKey = "dashboards.alertsChart.period",
  disabled = false,
  onPill,
  onCustomOpen,
  onCustomChange,
}: {
  pill: Pill;
  /** The chart's period, which bounds a custom range. */
  period?: DateRange;
  /** The committed custom range, once Custom has been opened. */
  custom?: DateRange;
  /** The preset pills, in their order (`ALERTS_CHART_PRESETS` for the chart); Custom follows. */
  presets: readonly { value: Exclude<Pill, "custom">; labelKey: MessageKey }[];
  /** Names the group of pills for screen readers. */
  labelKey?: MessageKey;
  disabled?: boolean;
  onPill: (pill: Exclude<Pill, "custom">) => void;
  /** Custom was picked: select it, its dates opening on the range on show. */
  onCustomOpen: () => void;
  onCustomChange: (range: DateRange) => void;
}) {
  const { t } = useTranslation();
  return (
    <Flex
      gap="6px"
      align="center"
      wrap="wrap"
      role="group"
      aria-label={t(labelKey)}
    >
      {presets.map(({ value, labelKey }) => {
        const selected = pill === value;
        return (
          <Button
            key={value}
            {...pillProps(selected)}
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onPill(value)}
          >
            {t(labelKey)}
          </Button>
        );
      })}
      <CustomPeriodPill
        selected={pill === "custom"}
        disabled={disabled}
        custom={custom}
        bounds={period}
        onOpen={onCustomOpen}
        onChange={onCustomChange}
      />
    </Flex>
  );
}
