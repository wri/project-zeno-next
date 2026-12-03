import { useState, type ReactNode } from "react";
import {
  Box,
  Button,
  Flex,
  IconButton,
  Text,
  type BoxProps,
} from "@chakra-ui/react";
import {
  CaretDownIcon,
  CaretUpIcon,
  CircleHalfIcon,
} from "@phosphor-icons/react";

import { useTranslation } from "@/src/shared/lib/i18n";

import { ColorBar } from "@/src/shared/ui/legend-primitives/ColorBar";
import { LegendDivergent } from "@/app/components/legend/LegendDivergent";
import { LegendSequential } from "@/app/components/legend/LegendSequential";
import { OpacityControl } from "@/src/shared/ui/legend-primitives/OpacityControl";
import { makeColorRamp } from "@/src/shared/ui/legend-primitives/makeColorRamp";
import { LegendInfoButton } from "@/app/components/legend/LegendInfoButton";
import type { ContextLegend } from "@/app/components/legend/types";
import {
  mapLegendFor,
  type MapLegend,
  type MapLegendClass,
  type MapLegendScale,
} from "../lib/mapLegend";
import type { MapWidgetLayer } from "../lib/mapWidgets";
import { ParamChip } from "@/src/shared/ui/ParamChip";
import { LayerInfoButton } from "@/src/shared/ui/LayerInfoButton";
import {
  CAPTURE_STATUS_COPY,
  type SceneSearchResult,
} from "@/src/features/imagery";
import type { Layer } from "@/app/store/layerManagerSlice";
import { buildImageryGroup } from "@/app/utils/imagery";

/** Per-sub-layer legend opacity, 0–100 (main dataset · context sub-layer). */
export interface MapWidgetOpacity {
  main: number;
  context: number;
}

/** Classes on the collapsed line; the rest show when the legend opens. */
const COLLAPSED_CLASSES = 3;

const ICON_BUTTON_PROPS = {
  variant: "ghost",
  size: "2xs",
  color: "fg.muted",
} as const;

/**
 * A dashboard map's legend. Collapsed, it is one line: the first classes (or
 * the colour scale), the context layer and the layer's settings. Open, it
 * shows every class and the dataset note. Paper cannot expand it, so the
 * export prints it open, without buttons.
 */
export default function DashboardMapLegend({
  layer,
  opacity,
  onOpacityChange,
  imageryScenes,
  print = false,
}: {
  layer: MapWidgetLayer;
  opacity: MapWidgetOpacity;
  onOpacityChange: (target: keyof MapWidgetOpacity, value: number) => void;
  /** Imagery kind, Sentinel-2: the scene search; undefined while it runs. */
  imageryScenes?: SceneSearchResult;
  print?: boolean;
}) {
  if (layer.kind === "imagery" && layer.imagery) {
    return (
      <ImageryWidgetLegend
        layer={layer}
        scenes={imageryScenes}
        opacity={opacity.main}
        onOpacityChange={(value) => onOpacityChange("main", value)}
        print={print}
      />
    );
  }
  return (
    <DatasetWidgetLegend
      layer={layer}
      opacity={opacity}
      onOpacityChange={onOpacityChange}
      print={print}
    />
  );
}

/**
 * An imagery map's legend: the explorer legend's parameter chips (dates,
 * window, cloud limit, area, ranking, scene count), read-only, and the note
 * when no scene matched. One block, the same on screen and on paper.
 */
function ImageryWidgetLegend({
  layer,
  scenes,
  opacity,
  onOpacityChange,
  print,
}: {
  layer: MapWidgetLayer;
  scenes?: SceneSearchResult;
  opacity: number;
  onOpacityChange: (value: number) => void;
  print: boolean;
}) {
  const { t } = useTranslation();
  const group = buildImageryGroup(
    [imageryLegendLayer(layer, scenes, opacity)],
    false
  );
  if (!group) return null;
  return (
    <Flex direction="column" gap="6px" pt="8px" fontSize="xs">
      <Flex align="center" gap="12px" minH="24px">
        <Text flex="1" minW={0} truncate>
          <Text as="span" fontWeight="semibold">
            {group.title}
          </Text>{" "}
          <Text as="span" color="fg.muted">
            {group.subtitle}
          </Text>
        </Text>
        {!print && (
          <Flex flexShrink={0}>
            {group.info && (
              <LayerInfoButton
                info={group.info}
                label={`About ${group.title}`}
                {...ICON_BUTTON_PROPS}
              />
            )}
            <OpacityButton
              label={t("dashboards.map.opacity")}
              value={opacity}
              onChange={onOpacityChange}
            />
          </Flex>
        )}
      </Flex>
      {group.updating ? (
        <Text color="fg.muted">{CAPTURE_STATUS_COPY.searching.card}</Text>
      ) : (
        <Flex gap={1} flexWrap="wrap" align="center">
          {group.params.map((p) => (
            <ParamChip
              key={p.label}
              label={p.label}
              value={p.value}
              colorScheme="purple"
              bg="white"
              maxValueWidth={p.maxValueWidth}
            />
          ))}
        </Flex>
      )}
      {group.note && <Text color="fg.muted">{group.note}</Text>}
    </Flex>
  );
}

/**
 * The widget's imagery as an explorer map layer, so the legend reads the
 * same chips and notes as the explorer's (buildImageryGroup). Sentinel-2
 * dates and scene counts come from the browser's search.
 */
export function imageryLegendLayer(
  layer: MapWidgetLayer,
  scenes: SceneSearchResult | undefined,
  opacity: number
): Layer {
  const { summary } = scenes ?? {};
  return {
    id: "widget-imagery",
    name: layer.title,
    type: "raster",
    visible: true,
    opacity: opacity / 100,
    imagery: {
      ...layer.imagery!,
      ...(summary
        ? {
            item_count: summary.itemCount,
            start_date: summary.startDate ?? null,
            end_date: summary.endDate ?? null,
            mean_cloud_cover: summary.meanCloudCover ?? null,
          }
        : {}),
    },
    ...(layer.sentinel2
      ? {
          sentinel2: {
            request: layer.sentinel2,
            status: scenes?.status ?? "searching",
            scenes: scenes?.scenes ?? [],
            found: scenes?.found,
          },
        }
      : {}),
  };
}

/** A dataset map's legend (classes or a colour scale, and parameters). */
function DatasetWidgetLegend({
  layer,
  opacity,
  onOpacityChange,
  print = false,
}: {
  layer: MapWidgetLayer;
  opacity: MapWidgetOpacity;
  onOpacityChange: (target: keyof MapWidgetOpacity, value: number) => void;
  print?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const legend = mapLegendFor(layer);
  if (!legend) return null;
  const { context } = legend;

  const controls = print ? null : (
    <Flex flexShrink={0}>
      <LegendInfoButton entry={legend} {...ICON_BUTTON_PROPS} />
      <OpacityButton
        label={t("dashboards.map.opacity")}
        value={opacity.main}
        onChange={(value) => onOpacityChange("main", value)}
      />
      <IconButton
        aria-label={t(
          open ? "dashboards.map.legend.less" : "dashboards.map.legend.more"
        )}
        aria-expanded={open}
        {...ICON_BUTTON_PROPS}
        onClick={() => setOpen(!open)}
      >
        {open ? <CaretUpIcon /> : <CaretDownIcon />}
      </IconButton>
    </Flex>
  );

  const contextControls =
    print || !context ? null : (
      <>
        <LegendInfoButton entry={context} {...ICON_BUTTON_PROPS} />
        <OpacityButton
          label={t("dashboards.map.contextOpacity", { layer: context.title })}
          value={opacity.context}
          onChange={(value) => onOpacityChange("context", value)}
        />
      </>
    );

  return print || open ? (
    <OpenLegend
      legend={legend}
      controls={controls}
      contextControls={contextControls}
    />
  ) : (
    <CollapsedLegend
      legend={legend}
      controls={controls}
      onExpand={() => setOpen(true)}
    />
  );
}

function CollapsedLegend({
  legend,
  controls,
  onExpand,
}: {
  legend: MapLegend;
  controls: ReactNode;
  onExpand: () => void;
}) {
  const { symbology, context, params } = legend;
  const hidden =
    symbology.kind === "classes"
      ? symbology.classes.length - COLLAPSED_CLASSES
      : 0;

  return (
    <Flex align="center" gap="12px" pt="8px" minH="32px" fontSize="xs">
      <Flex
        flex="1"
        minW={0}
        align="center"
        gap="12px"
        overflow="hidden"
        whiteSpace="nowrap"
      >
        {symbology.kind === "classes" ? (
          <ClassList
            classes={symbology.classes.slice(0, COLLAPSED_CLASSES)}
            ring={context?.color}
            display="flex"
            gap="12px"
          />
        ) : (
          <InlineScale scale={symbology} />
        )}
        {context && <Within context={context} />}
      </Flex>
      {hidden > 0 && (
        <Button
          variant="plain"
          size="xs"
          h="auto"
          p={0}
          color="primary.solid"
          flexShrink={0}
          onClick={onExpand}
        >
          +{hidden} more
        </Button>
      )}
      {params && <Params text={params} hideBelow="md" />}
      {controls}
    </Flex>
  );
}

function OpenLegend({
  legend,
  controls,
  contextControls,
}: {
  legend: MapLegend;
  controls: ReactNode;
  contextControls: ReactNode;
}) {
  const { title, note, symbology, params, context } = legend;

  return (
    <Flex direction="column" gap="8px" pt="8px" fontSize="xs">
      <Flex align="center" gap="12px" minH="24px">
        <Text flex="1" minW={0} fontWeight="semibold">
          {title}
        </Text>
        {params && <Params text={params} />}
        {controls}
      </Flex>
      {symbology.kind === "classes" ? (
        <ClassList
          classes={symbology.classes}
          ring={context?.color}
          display="grid"
          gridTemplateColumns="repeat(auto-fill, minmax(150px, 1fr))"
          columnGap="12px"
          rowGap="4px"
        />
      ) : (
        <Box maxW="320px">
          <ScaleLegend scale={symbology} />
        </Box>
      )}
      {context && (
        <Flex align="center" gap="4px">
          <Within context={context} />
          {contextControls}
        </Flex>
      )}
      <Text color="fg.muted">{note}</Text>
    </Flex>
  );
}

/**
 * A class colour. Inside a context layer it sits on a ring of the context
 * colour, as the data's pixels sit on the context layer on the map. The ring
 * is drawn inside the box: the collapsed line clips what is outside it.
 */
function Swatch({ color, ring }: { color: string; ring?: string }) {
  const size = ring ? "14px" : "10px";
  return (
    <Box
      aria-hidden
      w={size}
      h={size}
      flexShrink={0}
      borderRadius={ring ? "4px" : "2px"}
      bg={color}
      boxShadow={
        ring
          ? `inset 0 0 0 2px ${ring}`
          : "inset 0 0 0 1px rgba(19, 22, 25, 0.1)"
      }
    />
  );
}

/**
 * A class or context label. It wraps in the open legend; on the collapsed
 * line, which does not wrap, a long label ends in an ellipsis rather than
 * run over the next one.
 */
function Label({ text }: { text: string }) {
  return (
    <Text
      as="span"
      minW={0}
      overflow="hidden"
      textOverflow="ellipsis"
      title={text}
    >
      {text}
    </Text>
  );
}

function ClassItem({ item, ring }: { item: MapLegendClass; ring?: string }) {
  return (
    <Flex as="li" align="center" gap="6px" minW={0}>
      <Swatch color={item.color} ring={ring} />
      <Label text={item.label} />
    </Flex>
  );
}

/** The classes as a list; the caller sets the layout (a row, or a grid). */
function ClassList({
  classes,
  ring,
  ...layout
}: {
  classes: MapLegendClass[];
  ring?: string;
} & BoxProps) {
  return (
    <Box as="ul" listStyleType="none" m={0} p={0} minW={0} {...layout}>
      {classes.map((c, i) => (
        <ClassItem key={i} item={c} ring={ring} />
      ))}
    </Box>
  );
}

function InlineScale({ scale }: { scale: MapLegendScale }) {
  const ramp = makeColorRamp(scale.colors);
  return (
    <Flex align="center" gap="6px" flexShrink={0}>
      <Text as="span">{scale.minLabel}</Text>
      {ramp && (
        <Box w="96px">
          <ColorBar color={ramp} borderRadius="2px" />
        </Box>
      )}
      <Text as="span">{scale.maxLabel}</Text>
    </Flex>
  );
}

function ScaleLegend({ scale }: { scale: MapLegendScale }) {
  const Scale = scale.kind === "divergent" ? LegendDivergent : LegendSequential;
  return (
    <Scale
      unit={scale.unit}
      minLabel={scale.minLabel}
      maxLabel={scale.maxLabel}
      color={scale.colors}
    />
  );
}

function Within({ context }: { context: ContextLegend }) {
  return (
    <Flex align="center" gap="6px" minW={0} color="fg.muted">
      <Text as="span" fontStyle="italic" flexShrink={0}>
        within
      </Text>
      <Swatch color={context.color} />
      <Label text={context.title} />
    </Flex>
  );
}

function Params({ text, hideBelow }: { text: string; hideBelow?: "md" }) {
  return (
    <Text
      flexShrink={0}
      hideBelow={hideBelow}
      fontFamily="mono"
      fontSize="10px"
      lineHeight="14px"
      letterSpacing="0.04em"
      textTransform="uppercase"
      color="fg.muted"
    >
      {text}
    </Text>
  );
}

function OpacityButton({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <OpacityControl value={value} onValueChange={onChange}>
      <IconButton aria-label={label} {...ICON_BUTTON_PROPS}>
        <CircleHalfIcon />
      </IconButton>
    </OpacityControl>
  );
}
