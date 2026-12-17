import { useRef, useState, useLayoutEffect } from "react";
import { Box, Flex, Text } from "@chakra-ui/react";

import ChartWidget from "@/app/components/widgets/ChartWidget";
import type { InsightWidget } from "@/src/entities/insight";
import { abbreviateYear, formatXAxisLabel } from "@/app/utils/formatCharts";
import { formatTick } from "@/src/shared/lib/chart-ticks";
import { useTranslation } from "@/src/shared/lib/i18n";
import { formatSigned } from "@/src/shared/lib/number-format";

import type { NetFluxVariant } from "../model/net-flux-variants";
import { NetFluxHatchDefs, NetFluxLegend } from "./NetFluxLegend";
import { NetFluxTooltip } from "./NetFluxTooltip";

interface NetFluxChartBodyProps {
  /** The widget already narrowed to the active measure. */
  widget: InsightWidget;
  variant: NetFluxVariant;
  expanded?: boolean;
  fitYAxis?: boolean;
  fullWidth?: boolean;
}

interface Endpoint {
  year: string;
  value: number;
}

function endpoints(
  variant: NetFluxVariant,
  xAxis: string
): { first: Endpoint; last: Endpoint } | null {
  const rows = variant.data;
  if (rows.length === 0) return null;
  const read = (row: Record<string, unknown>): Endpoint => ({
    year: String(row[xAxis]),
    value: Number(row[variant.lineField]) || 0,
  });
  return { first: read(rows[0]), last: read(rows[rows.length - 1]) };
}

/**
 * The design's chart header: the named metric with its value at each end of
 * the series, the unit, and the fixed-agriculture caveat beneath.
 */
function TimeSeriesHeader({
  variant,
  xAxis,
}: {
  variant: NetFluxVariant;
  xAxis: string;
}) {
  const { t } = useTranslation();
  const ends = endpoints(variant, xAxis);
  if (!ends) return null;

  const { first, last } = ends;
  const { negative, positive } = variant.divergentColors;
  const tint = (value: number) => (value < 0 ? negative : positive);
  return (
    <Box>
      <Text
        fontFamily="body"
        fontWeight="normal"
        color="#172B7A"
        fontSize="15px"
        lineHeight="normal"
      >
        {t("analysis.flux.net.headline")}{" "}
        <Text as="span" color={tint(first.value)}>
          {formatSigned(first.value)}
        </Text>{" "}
        <Text as="span" fontSize="12px" color="#565E7B">
          ({first.year})
        </Text>{" "}
        →{" "}
        <Text as="span" color={tint(last.value)}>
          {formatSigned(last.value)}
        </Text>{" "}
        <Text as="span" fontSize="12px" color="#565E7B">
          ({last.year})
        </Text>{" "}
        <Text as="span" fontSize="14px" color="#565E7B">
          {t("analysis.flux.unit")}
        </Text>
      </Text>
      <Text fontFamily="body" fontSize="13px" color="neutral.700" mt="2px">
        {t("analysis.flux.note.overTime")}
      </Text>
    </Box>
  );
}

// ponytail: no design spec gives an exact breakpoint for the 20XX→'XX switch,
// just "when the container width reduces beyond a point" — 450px is picked as
// the point below which the default in-card width (~388-420px) falls but the
// fullscreen/dashboard-fullWidth views don't. Revisit against the real design
// once it specifies one.
const NARROW_X_AXIS_WIDTH = 450;

/**
 * Net-flux chart body — the design's own composition of a stat header, the
 * stacked/line plot, and a grouped Emissions/Removals legend. Swapped in by
 * `WidgetMessage` for this chart type in place of a bare `ChartWidget`; the
 * chart's built-in legend is suppressed in favour of the grouped one.
 */
export function NetFluxChartBody({
  widget,
  variant,
  expanded,
  fitYAxis,
  fullWidth,
}: NetFluxChartBodyProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isNarrow, setIsNarrow] = useState(false);

  useLayoutEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      setIsNarrow(entry.contentRect.width < NARROW_X_AXIS_WIDTH);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <Flex direction="column" gap="16px" w="full">
      <NetFluxHatchDefs />
      <TimeSeriesHeader variant={variant} xAxis={widget.xAxis} />
      <div ref={containerRef}>
        <ChartWidget
          widget={widget}
          showLegend={false}
          expanded={expanded}
          fitYAxis={fitYAxis}
          fullWidth={fullWidth}
          yTicks={variant.yTicks}
          yDomain={variant.yDomain}
          yTickFormatter={formatTick}
          yAxisLabel={t("analysis.flux.net.axis", {
            unit: t("analysis.flux.unit"),
          })}
          tooltipContent={NetFluxTooltip}
          xTickFormatter={
            isNarrow
              ? (value, key) =>
                  key?.toString().toLowerCase() === "year"
                    ? abbreviateYear(value)
                    : String(formatXAxisLabel(value, key))
              : undefined
          }
        />
      </div>
      <NetFluxLegend legend={variant.legend} />
    </Flex>
  );
}
