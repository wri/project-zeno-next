import { useMemo } from "react";
import { Box, Flex } from "@chakra-ui/react";

import type { InsightWidget } from "@/src/entities/insight";
import { useTranslation } from "@/src/shared/lib/i18n";
import { MEASURE_LABEL, MeasureInfo } from "@/src/shared/ui/MeasureInfo";
import { Pill } from "@/src/shared/ui/Pill";

import { parseFluxNodes, type FluxMeasure } from "../model/hierarchy";
import { treeViewKey } from "../model/tree-view-store";
import { useTreeView } from "./use-tree-view";

const MEASURE_OPTIONS: FluxMeasure[] = ["net", "gross"];

/**
 * The design's MEASURE dropdown pill. Unlike the time-series insight there is
 * no DETAIL pill here — detail is driven by the tree's own disclosure carets,
 * so the "summary" / "categories" / "full view" frames are expansion states
 * rather than a separate control.
 *
 * Rendered on the workspace shell above the widget card, so it reads from the
 * shared view store rather than taking the selection as a prop.
 */
export function GhgFluxMeasurePill({
  widget,
  showDivider = true,
}: {
  widget: InsightWidget;
  showDivider?: boolean;
}) {
  const { t } = useTranslation();
  // See GhgFluxTreeBody: memoize on the source data so the expansion-seeding
  // effect in useTreeView doesn't refire on every unrelated re-render.
  const nodes = useMemo(() => parseFluxNodes(widget.data), [widget.data]);
  const { measure, setMeasure } = useTreeView(treeViewKey(widget), nodes);

  return (
    <Flex direction="column" gap="8px">
      {showDivider && <Box borderTop="1px solid" borderColor="#DDE2F5" />}
      <Flex>
        <Pill
          label={t("analysis.flux.measure")}
          value={measure}
          options={MEASURE_OPTIONS.map((value) => ({
            value,
            label: t(MEASURE_LABEL[value]),
          }))}
          onSelect={setMeasure}
          info={<MeasureInfo />}
        />
      </Flex>
    </Flex>
  );
}
