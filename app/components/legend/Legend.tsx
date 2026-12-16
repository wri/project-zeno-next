import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Flex,
  Box,
  Text,
  IconButton,
  chakra,
  Collapsible,
} from "@chakra-ui/react";
import {
  DotsSixVerticalIcon,
  StackIcon,
  CaretDownIcon,
  CaretUpIcon,
} from "@phosphor-icons/react";
import { Reorder, useDragControls } from "motion/react";

import { isImageryGroup, LayerActionHandler, LegendEntry } from "./types";
import type { LegendAoi, LegendBoundary } from "./useLegendHook";
import { LayerEntry } from "./LayerEntry";
import { ImageryLegendEntry } from "./ImageryLegendEntry";
import { LegendInfoButton } from "./LegendInfoButton";
import { ParamChip } from "@/src/shared/ui/ParamChip";
import { useTranslation } from "@/src/shared/lib/i18n";

const ChReorderGroup = chakra(Reorder.Group);
const ChReorderItem = chakra(Reorder.Item);

/**
 * Props for the Legend component.
 */
interface LegendProps {
  layers: LegendEntry[];
  onLayerAction?: LayerActionHandler;
  aois?: LegendAoi[];
  onRemoveAoi?: (layerId: string) => void;
  /** Visible boundary layer: the first AREA pill, with its info button. */
  boundary?: LegendBoundary | null;
  onRemoveBoundary?: () => void;
  /** Rendered in the header beside the collapse caret (e.g. a Datasets button). */
  headerAction?: ReactNode;
}

/**
 * Legend component displaying a draggable, reorderable list of map layers with
 * accordion-style expand/collapse. Only one layer is expanded at a time.
 *
 * @param props.layers - Array of LegendLayer objects to display.
 */
export function Legend(props: LegendProps) {
  const {
    layers,
    onLayerAction,
    aois,
    onRemoveAoi,
    boundary,
    onRemoveBoundary,
    headerAction,
  } = props;
  const { t } = useTranslation();

  // Controls whether the whole legend body is collapsed to just the header.
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Track which layers are expanded (multiple can be open).
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const prevLayerIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const currentIds = new Set(layers.map((l) => l.id));
    const prevLayerIds = prevLayerIdsRef.current;

    // Detect newly added layers
    const newIds = [...currentIds].filter((id) => !prevLayerIds.has(id));
    if (newIds.length > 0) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        // When adding a layer would result in ≥3 total layers, collapse
        // existing items so only the new one is expanded.
        if (currentIds.size >= 3) {
          next.clear();
        }
        // Expand each newly added layer
        for (const id of newIds) {
          next.add(id);
        }
        return next;
      });
    } else {
      // Remove expanded ids for layers that were removed
      setExpandedIds((prev) => {
        const next = new Set(prev);
        let changed = false;
        for (const id of prev) {
          if (!currentIds.has(id)) {
            next.delete(id);
            changed = true;
          }
        }
        return changed ? next : prev;
      });

      // If nothing is expanded and there are layers, expand the last one
      setExpandedIds((prev) => {
        if (prev.size === 0 && layers.length > 0) {
          return new Set([layers[layers.length - 1].id]);
        }
        return prev;
      });
    }

    prevLayerIdsRef.current = currentIds;
  }, [layers]);

  const hasAois = !!aois && aois.length > 0;
  const hasAreaChips = hasAois || !!boundary;
  if (!layers.length && !hasAreaChips) return null;

  return (
    <Flex
      w="100%"
      maxH={{ base: "50vh", md: "60vh" }}
      bg="#F7F9FF"
      border="1px solid"
      borderColor="#D7D3D0"
      rounded="4px"
      flexDirection="column"
      overflow="hidden"
      pointerEvents="all"
      flexShrink={0}
    >
      {/* Always-visible header — 28px section header per Figma */}
      <Flex
        h="28px"
        px="16px"
        py="6px"
        gap="8px"
        alignItems="center"
        justifyContent="space-between"
        borderBottom="1px solid"
        borderColor="#DDE2F5"
        flexShrink={0}
      >
        {/* Icon + label group (matches Figma: width 83, height 16, gap 8px) */}
        <Flex alignItems="center" gap="8px" h="16px">
          <StackIcon size={12} color="#0049AA" />
          <Text
            fontSize="10px"
            fontWeight="400"
            fontFamily="mono"
            lineHeight="16px"
            letterSpacing="0.03em"
            textTransform="uppercase"
            color="#656E7B"
          >
            {t("legend.title")}
          </Text>
        </Flex>
        <Flex alignItems="center" gap="8px">
          {headerAction}
          <IconButton
            variant="ghost"
            size="2xs"
            p={0}
            minW="16px"
            h="16px"
            w="16px"
            color="#656E7B"
            aria-label={t(isCollapsed ? "legend.expand" : "legend.collapse")}
            onClick={() => setIsCollapsed((prev) => !prev)}
          >
            {isCollapsed ? (
              <CaretDownIcon size={12} weight="bold" />
            ) : (
              <CaretUpIcon size={12} weight="bold" />
            )}
          </IconButton>
        </Flex>
      </Flex>

      {/* Collapsible body — animates height on open/close */}
      <Collapsible.Root open={!isCollapsed}>
        <Collapsible.Content>
          {layers.length > 0 && (
            <ChReorderGroup
              axis="y"
              values={layers}
              onReorder={(layers: LegendEntry[]) =>
                onLayerAction?.({ action: "reorder", payload: { layers } })
              }
              listStyleType="none"
              fontSize="xs"
              p={0}
              m={0}
              w="100%"
              overflowY="auto"
              maxH="200px"
            >
              {layers.map((item) => (
                <Item
                  key={item.id}
                  item={item}
                  expanded={expandedIds.has(item.id)}
                  onToggleExpand={() =>
                    setExpandedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(item.id)) {
                        next.delete(item.id);
                      } else {
                        next.add(item.id);
                      }
                      return next;
                    })
                  }
                  onLayerAction={(details) => onLayerAction?.(details)}
                />
              ))}
            </ChReorderGroup>
          )}
          {hasAreaChips && (
            <>
              {layers.length > 0 && <Box h="1px" bg="#DDE2F5" />}
              <Flex
                bg="#F7F9FF"
                flexWrap="wrap"
                gap="8px"
                pt="8px"
                pr={0}
                pb="8px"
                pl="24px"
              >
                {boundary && (
                  <Flex align="center" gap="1">
                    <ParamChip
                      label={t("paramChip.area")}
                      value={boundary.title}
                      colorScheme="blue"
                      bg="white"
                      maxValueWidth="22ch"
                      onRemove={onRemoveBoundary}
                      removeLabel={t("legend.area.hide", {
                        name: boundary.title,
                      })}
                    />
                    <LegendInfoButton
                      entry={boundary}
                      variant="ghost"
                      size="xs"
                      h="5"
                      minW="5"
                    />
                  </Flex>
                )}
                {aois?.map((aoi) => (
                  <ParamChip
                    key={`${aoi.layerId}-${aoi.name}`}
                    label={t("paramChip.area")}
                    value={aoi.name}
                    colorScheme="blue"
                    bg="white"
                    onRemove={
                      onRemoveAoi ? () => onRemoveAoi(aoi.layerId) : undefined
                    }
                    removeLabel={t("legend.area.remove", { name: aoi.name })}
                  />
                ))}
              </Flex>
            </>
          )}
        </Collapsible.Content>
      </Collapsible.Root>
    </Flex>
  );
}

/**
 * Item component representing a single draggable/reorderable layer entry in the
 * legend.
 */
function Item(props: {
  item: LegendEntry;
  expanded: boolean;
  onToggleExpand: () => void;
  onLayerAction: LayerActionHandler;
}) {
  const { item, expanded, onToggleExpand, onLayerAction } = props;
  const dragControls = useDragControls();

  return (
    <ChReorderItem
      value={item}
      id={item}
      dragListener={false}
      dragControls={dragControls}
      p={2}
      pl={1}
      display="flex"
      gap={1}
      bg="bg"
      borderBottom="1px solid"
      borderColor="border"
      _last={{ borderBottom: "none" }}
    >
      <IconButton
        variant="ghost"
        size="xs"
        p={0}
        minW="18px"
        h="18px"
        mt="2px"
        cursor="grab"
        onPointerDown={(event) => dragControls.start(event)}
      >
        <DotsSixVerticalIcon />
      </IconButton>
      {isImageryGroup(item) ? (
        <ImageryLegendEntry
          {...item}
          expanded={expanded}
          onToggleExpand={onToggleExpand}
          onLayerAction={onLayerAction}
        />
      ) : (
        <LayerEntry
          {...item}
          expanded={expanded}
          onToggleExpand={onToggleExpand}
          onLayerAction={onLayerAction}
        />
      )}
    </ChReorderItem>
  );
}
