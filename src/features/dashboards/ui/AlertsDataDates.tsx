import { Flex, Text } from "@chakra-ui/react";

import { useTranslation } from "@/src/shared/lib/i18n";
import { InfoTooltip } from "@/src/shared/ui/InfoTooltip";

const SIZES = {
  sm: { icon: 14, fontSize: "10px", color: "#565E7B", nowrap: true },
  md: { icon: 16, fontSize: "12px", color: "#656E7B", nowrap: false },
} as const;

/**
 * How current the alerts data is: the label the container words
 * (`formatFreshness`, day first and in capitals) beside the tooltip every
 * alerts date line carries. `sm` is the widget card's params row; `md` is
 * the dashboards list's summary row.
 */
export function AlertsDataDates({
  label,
  size = "sm",
}: {
  label: string;
  size?: keyof typeof SIZES;
}) {
  const { t } = useTranslation();
  const s = SIZES[size];
  return (
    <Flex align="center" gap="4px" color={s.color}>
      {/* Users read an alert date a week old as data that stopped updating,
          so the tooltip says how often new data arrives. */}
      <InfoTooltip
        about={t("dashboards.alerts.dataTooltip.about")}
        size={s.icon}
      >
        {t("dashboards.alerts.dataTooltip")}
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
