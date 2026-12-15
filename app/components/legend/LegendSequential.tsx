import { Box, Flex, Text, VisuallyHidden } from "@chakra-ui/react";

import {
  SymbolColor,
  SymbolColorValue,
} from "@/src/shared/ui/legend-primitives/types";
import { makeColorRamp } from "@/src/shared/ui/legend-primitives/makeColorRamp";
import { ColorBar } from "@/src/shared/ui/legend-primitives/ColorBar";
import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * LegendSequential component rendering a sequential color ramp with min/max
 * labels.
 * @param props.minLabel - Minimum value label.
 * @param props.maxLabel - Maximum value label.
 * @param props.color - Array of colors or color/value stops for the ramp.
 */
export function LegendSequential(props: {
  unit?: string;
  minLabel: string;
  maxLabel: string;
  color: SymbolColor[] | SymbolColorValue[];
}) {
  const { unit, minLabel, maxLabel, color } = props;
  const { t } = useTranslation();

  const colorRamp = makeColorRamp(color);
  if (!colorRamp) return null;

  return (
    <Box w="100%">
      {unit && (
        <Flex justifyContent="flex-end">
          <Text as="span" fontSize="xs">
            {unit}
          </Text>
        </Flex>
      )}
      <ColorBar color={colorRamp} />
      <Flex justifyContent="space-between" fontSize="xs">
        <VisuallyHidden>{t("legend.range.from")}</VisuallyHidden>
        <Text as="span">{minLabel}</Text>
        <VisuallyHidden>{t("legend.range.to")}</VisuallyHidden>
        <Text as="span">{maxLabel}</Text>
      </Flex>
    </Box>
  );
}
