import { Box, Flex } from "@chakra-ui/react";

import useInsightStore from "@/app/store/insightStore";
import type { InsightWidget } from "@/src/entities/insight";
import { useTranslation } from "@/src/shared/lib/i18n";
import { InfoDefinition, InfoTitle } from "@/src/shared/ui/InfoTooltip";
import { MEASURE_LABEL, MeasureInfo } from "@/src/shared/ui/MeasureInfo";
import { Pill } from "@/src/shared/ui/Pill";

import { useNetFluxDetail, useNetFluxView } from "./use-net-flux-view";
import {
  netFluxGroupKey,
  netFluxSiblings,
  netFluxWidgetDetailPillLabel,
} from "../model/net-flux-siblings";
import { netFluxViewKey } from "../model/net-flux-view-store";
import { type NetFluxMeasure } from "../model/net-flux-variants";

const MEASURE_OPTIONS: NetFluxMeasure[] = ["gross", "net"];

/** What the DETAIL pill selects by: the sibling's id, or its title for one rehydrated without an id. */
const detailValue = (w: InsightWidget) => w.id ?? w.title;

function DetailInfo() {
  const { t } = useTranslation();
  return (
    <Box>
      <InfoTitle>{t("analysis.flux.detail.info.title")}</InfoTitle>
      <InfoDefinition term={t("analysis.flux.detail.info.summary")}>
        {t("analysis.flux.detail.info.summary.text")}
      </InfoDefinition>
      <InfoDefinition term={t("analysis.flux.detail.info.category")}>
        {t("analysis.flux.detail.info.category.text")}
      </InfoDefinition>
      <InfoDefinition term={t("analysis.flux.detail.info.full")}>
        {t("analysis.flux.detail.info.full.text")}
      </InfoDefinition>
    </Box>
  );
}

/**
 * DETAIL / MEASURE controls for the net-flux insight. In the workspace these
 * sit above the widget card on the shell background, per the design's "Widget
 * toolbar (reusable)" frame; elsewhere (dashboards, /chart-debug)
 * `WidgetMessage` renders them inline at the top of the card instead.
 *
 * DETAIL selects between the three roll-ups `LGMSChartGenerator` returns
 * (Full detail / Category / Summary) rather than re-slicing one payload. It is
 * hidden when the widget has no siblings — a single chart, or one with no
 * `insightId` to group by.
 *
 * By default the siblings are found in the map workspace's insight store by
 * `insightId`. Surfaces that render an analysis from somewhere else (the
 * dashboard module, the Analyses pane) hold its charts directly, so they pass
 * `siblings` and the `groupKey` the DETAIL choice is remembered under — see
 * `netFluxRollups`.
 */
export function NetFluxToolbar({
  widget,
  siblings: siblingsProp,
  groupKey: groupKeyProp,
  showDivider = true,
  print = false,
}: {
  widget: InsightWidget;
  /** The roll-ups to choose between, default detail first. */
  siblings?: InsightWidget[];
  /** Key the DETAIL choice is stored under; required alongside `siblings`. */
  groupKey?: string;
  showDivider?: boolean;
  /**
   * The export prints every roll-up, so DETAIL names this chart's own detail
   * and offers no other, rather than following the group's choice.
   */
  print?: boolean;
}) {
  const { t } = useTranslation();
  const insights = useInsightStore((s) => s.insights);
  const siblings = siblingsProp ?? netFluxSiblings(insights, widget);
  const groupKey = groupKeyProp ?? netFluxGroupKey(widget);
  const { selected, select } = useNetFluxDetail(groupKey, siblings);
  const { measure, setMeasure } = useNetFluxView(netFluxViewKey(widget));

  return (
    <Flex direction="column" gap="8px">
      {showDivider && <Box borderTop="1px solid" borderColor="#DDE2F5" />}
      <Flex gap="8px" wrap="wrap">
        {siblings.length > 1 && (
          <Pill
            label={t("analysis.flux.detail")}
            value={detailValue(print ? widget : (selected ?? widget))}
            options={(print ? [widget] : siblings).map((w) => ({
              value: detailValue(w),
              label: netFluxWidgetDetailPillLabel(w),
            }))}
            onSelect={print ? () => {} : select}
            minW="160px"
            info={<DetailInfo />}
          />
        )}
        <Pill
          label={t("analysis.flux.measure")}
          value={measure}
          options={MEASURE_OPTIONS.map((value) => ({
            value,
            label: t(MEASURE_LABEL[value]),
          }))}
          onSelect={setMeasure}
          minW="160px"
          info={<MeasureInfo />}
        />
      </Flex>
    </Flex>
  );
}
