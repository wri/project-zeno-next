import { Box } from "@chakra-ui/react";

import type { FluxMeasure } from "@/src/shared/lib/flux-tooltip";
import { useTranslation, type MessageKey } from "@/src/shared/lib/i18n";

import { InfoDefinition, InfoTitle } from "./InfoTooltip";
import { Pill } from "./Pill";

/** What each measure is called, on the pill and in its tooltip. */
const MEASURE_LABEL: Record<FluxMeasure, MessageKey> = {
  gross: "analysis.flux.measure.gross",
  net: "analysis.flux.measure.net",
};

function MeasureInfo() {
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

/** The design's MEASURE dropdown, on both GHG flux charts. */
export function MeasurePill({
  value,
  options,
  onSelect,
  minW,
}: {
  value: FluxMeasure;
  /** In the order the menu lists them. */
  options: readonly FluxMeasure[];
  onSelect: (measure: FluxMeasure) => void;
  minW?: string;
}) {
  const { t } = useTranslation();
  return (
    <Pill
      label={t("analysis.flux.measure")}
      value={value}
      options={options.map((option) => ({
        value: option,
        label: t(MEASURE_LABEL[option]),
      }))}
      onSelect={onSelect}
      minW={minW}
      info={<MeasureInfo />}
    />
  );
}
