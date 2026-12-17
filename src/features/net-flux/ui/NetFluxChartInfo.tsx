import { Box, Text } from "@chakra-ui/react";

import { useTranslation } from "@/src/shared/lib/i18n";
import { InfoTitle, InfoTooltip } from "@/src/shared/ui/InfoTooltip";

export function NetFluxChartInfo() {
  const { t } = useTranslation();
  return (
    <InfoTooltip>
      <Box>
        <InfoTitle>{t("analysis.flux.info.title")}</InfoTitle>
        <Text mb="8px">{t("analysis.flux.info.overTime")}</Text>
        <Text mb="8px">{t("analysis.flux.info.overTime.levels")}</Text>
        <Text color="#8A8F98" fontSize="11px">
          {t("analysis.flux.info.overTime.more")}
        </Text>
      </Box>
    </InfoTooltip>
  );
}
