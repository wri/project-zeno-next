import { Box, Flex, Text, VisuallyHidden } from "@chakra-ui/react";

import {
  SymbolColor,
  SymbolColorValue,
} from "@/src/shared/ui/legend-primitives/types";
import { makeColorRamp } from "@/src/shared/ui/legend-primitives/makeColorRamp";
import { ColorBar } from "@/src/shared/ui/legend-primitives/ColorBar";
import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * LegendDivergent component rendering a divergent color ramp with min/zero/max
 * labels.
 * @param props.min - Minimum value label.
 * @param props.max - Maximum value label.
 * @param props.color - Array of colors or color/value stops for the ramp.
 */
export function LegendDivergent(props: {
  unit: string;
  minLabel: string;
  maxLabel: string;
  color: SymbolColor[] | SymbolColorValue[];
}) {
  const { unit, minLabel, maxLabel, color } = props;
  const { t } = useTranslation();
  const colorRamp = makeColorRamp(color as SymbolColor[] | SymbolColorValue[]);
  if (!colorRamp) return null;

  return (
    <Box w="100%">
      <Flex justifyContent="flex-end">
        <Text as="span" fontSize="xs">
          {unit}
        </Text>
      </Flex>
      <ColorBar color={colorRamp} />
      <Box position="relative" h="20px">
        <Flex
          justifyContent="space-between"
          fontSize="xs"
          position="absolute"
          w="100%"
        >
          <VisuallyHidden>{t("legend.range.from")}</VisuallyHidden>
          <Text as="span">{minLabel}</Text>
          <VisuallyHidden>{t("legend.range.to")}</VisuallyHidden>
          <Text as="span">{maxLabel}</Text>
        </Flex>
        <Flex
          justifyContent="center"
          fontSize="xs"
          position="absolute"
          w="100%"
        >
          <VisuallyHidden>0</VisuallyHidden>
          <Text as="span">0</Text>
        </Flex>
      </Box>
    </Box>
  );
}
