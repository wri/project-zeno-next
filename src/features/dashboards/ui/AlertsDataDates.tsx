import { Flex, Text } from "@chakra-ui/react";

import { useTranslation, type MessageKey } from "@/src/shared/lib/i18n";
import { InfoTooltip } from "@/src/shared/ui/InfoTooltip";

const SIZES = {
  sm: { icon: 14, fontSize: "10px", color: "#565E7B", nowrap: true },
  md: { icon: 16, fontSize: "12px", color: "#656E7B", nowrap: false },
} as const;

/** The integrated alerts' tooltip: the data arrives about once a week. */
const INTEGRATED_TOOLTIP = {
  labelKey: "dashboards.alerts.dataTooltip.label",
  bodyKey: "dashboards.alerts.dataTooltip",
} as const satisfies Record<string, MessageKey>;

/**
 * How current the alerts data is: the label the container words
 * (`formatFreshness`, day first and in capitals) beside the tooltip every
 * alerts date line carries. `sm` is the widget card's params row; `md` is
 * the dashboards list's summary row. `tooltip` says how often the dataset's
 * new data arrives: the integrated alerts' by default, the fire alerts' for
 * the fire alerts card.
 */
export function AlertsDataDates({
  label,
  size = "sm",
  tooltip = INTEGRATED_TOOLTIP,
  periods = [],
}: {
  label: string;
  size?: keyof typeof SIZES;
  tooltip?: { labelKey: MessageKey; bodyKey: MessageKey };
  /** Lines under the tooltip's text: the exact days counted, per source. */
  periods?: string[];
}) {
  const { t } = useTranslation();
  const s = SIZES[size];
  return (
    <Flex align="center" gap="4px" color={s.color}>
      {/* Users read an alert date a week old as data that stopped updating,
          so the tooltip says how often new data arrives. */}
      <InfoTooltip label={t(tooltip.labelKey)} size={s.icon}>
        {t(tooltip.bodyKey)}
        {periods.map((period, index) => (
          <Text key={period} mt={index === 0 ? "8px" : undefined}>
            {period}
          </Text>
        ))}
      </InfoTooltip>
      <Text
        fontFamily="mono"
        fontSize={s.fontSize}
        lineHeight="16px"
        whiteSpace={s.nowrap ? "nowrap" : undefined}
      >
        {label}
      </Text>
    </Flex>
  );
}
