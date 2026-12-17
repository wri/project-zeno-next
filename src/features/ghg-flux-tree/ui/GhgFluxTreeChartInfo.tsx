import { Box, Text } from "@chakra-ui/react";

import { useTranslation } from "@/src/shared/lib/i18n";
import { InfoTitle, InfoTooltip } from "@/src/shared/ui/InfoTooltip";

export function GhgFluxTreeChartInfo() {
  const { t } = useTranslation();
  return (
    <InfoTooltip>
      <Box>
        <InfoTitle>{t("analysis.flux.info.title")}</InfoTitle>
        <Text mb="8px">{t("analysis.flux.info.average")}</Text>
        <Text mb="8px">{t("analysis.flux.info.average.levels")}</Text>
        <Text color="#8A8F98" fontSize="11px">
          {t("analysis.flux.info.average.more")}
        </Text>
      </Box>
    </InfoTooltip>
  );
}
