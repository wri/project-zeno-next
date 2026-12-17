import { Box } from "@chakra-ui/react";

import { useTranslation, type MessageKey } from "@/src/shared/lib/i18n";

import { InfoDefinition, InfoTitle } from "./InfoTooltip";

/** What each measure is called, on the MEASURE pills and in their tooltip. */
export const MEASURE_LABEL = {
  gross: "analysis.flux.measure.gross",
  net: "analysis.flux.measure.net",
} as const satisfies Record<string, MessageKey>;

export function MeasureInfo() {
  const { t } = useTranslation();
  return (
    <Box>
      <InfoTitle>{t("analysis.flux.measure.info.title")}</InfoTitle>
      <InfoDefinition term={t(MEASURE_LABEL.gross)}>
        {t("analysis.flux.measure.info.gross")}
      </InfoDefinition>
      <InfoDefinition term={t(MEASURE_LABEL.net)}>
        {t("analysis.flux.measure.info.net")}
      </InfoDefinition>
    </Box>
  );
}
