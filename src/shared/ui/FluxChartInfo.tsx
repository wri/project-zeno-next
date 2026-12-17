import { Box, Text } from "@chakra-ui/react";

import { useTranslation } from "@/src/shared/lib/i18n";

import { InfoTitle, InfoTooltip } from "./InfoTooltip";

/** The "About this chart" tooltip beside the title of a GHG flux chart. */
export function FluxChartInfo({ chart }: { chart: "overTime" | "average" }) {
  const { t } = useTranslation();
  return (
    <InfoTooltip>
      <Box>
        <InfoTitle>{t("analysis.flux.info.title")}</InfoTitle>
        <Text mb="8px">{t(`analysis.flux.info.${chart}`)}</Text>
        <Text mb="8px">{t(`analysis.flux.info.${chart}.levels`)}</Text>
        <Text color="#8A8F98" fontSize="11px">
          {t(`analysis.flux.info.${chart}.more`)}
        </Text>
      </Box>
    </InfoTooltip>
  );
}
