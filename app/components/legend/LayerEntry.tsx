import {
  Flex,
  Heading,
  Text,
  Box,
  ButtonGroup,
  IconButton,
  Collapsible,
} from "@chakra-ui/react";
import {
  XIcon,
  CircleHalfIcon,
  CaretDownIcon,
  ArrowBendDownRightIcon,
} from "@phosphor-icons/react";
import { LegendInfoButton } from "./LegendInfoButton";
import { OpacityControl } from "@/src/shared/ui/legend-primitives/OpacityControl";
import type {
  LegendLayer,
  LegendContextLayer,
  LayerActionHandler,
} from "./types";
import { ParamChip } from "@/src/shared/ui/ParamChip";
import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * LayerEntry component displaying details, controls, and legend swatches for a
 * map layer. Accordion-style: collapsed shows title + controls, expanded shows
 * symbology and notes.
 *
 * @param props - LegendLayer properties and onLayerAction callback.
 */
export function LayerEntry(
  props: LegendLayer & {
    onLayerAction: LayerActionHandler;
    expanded?: boolean;
    onToggleExpand?: () => void;
  }
) {
  const {
    id,
    title,
    params,
    contextLayer,
    symbology,
    children,
    opacity,
    hideOpacityControl,
    onLayerAction,
    expanded = false,
    onToggleExpand,
  } = props;
  const { t } = useTranslation();

  return (
    <Flex
      flexDir="column"
      w="100%"
      minW={0}
      fontFamily="body"
      lineHeight="shorter"
    >
      {/* Header row — always visible */}
      <Flex justifyContent="space-between" gap={1} alignItems="center">
        {/* Clickable title area to toggle accordion */}
        <Flex
          gap={1}
          alignItems="center"
          fontSize="sm"
          cursor="pointer"
          onClick={onToggleExpand}
          flex={1}
          minW={0}
        >
          <IconButton
            variant="ghost"
            size="xs"
            p={0}
            minW="14px"
            h="14px"
            pointerEvents="none"
            css={{
              transform: expanded ? "rotate(0deg)" : "rotate(-90deg)",
              transition: "transform 0.15s ease",
            }}
          >
            <CaretDownIcon size={12} />
          </IconButton>
          <Heading as="h3" size="sm" m={0} truncate>
            {title}
          </Heading>
        </Flex>
        <ButtonGroup
          variant="ghost"
          size="xs"
          gap={0}
          flexShrink={0}
          css={{
            "& button": {
              h: 6,
              minW: 6,
            },
          }}
        >
          <LegendInfoButton entry={props} />
          {!hideOpacityControl && (
            <OpacityControl
              value={opacity}
              onValueChange={(value) =>
                onLayerAction({
                  action: "opacity",
                  payload: { id: id, opacity: value },
                })
              }
            >
              <IconButton
                aria-label={t("dashboards.map.contextOpacity", {
                  layer: title,
                })}
              >
                <CircleHalfIcon />
              </IconButton>
            </OpacityControl>
          )}
          <IconButton
            aria-label={t("legend.layer.remove", { layer: title })}
            onClick={() =>
              onLayerAction({ action: "remove", payload: { id: id } })
            }
          >
            <XIcon />
          </IconButton>
        </ButtonGroup>
      </Flex>

      {/* Collapsible body — symbology → params → within → notes */}
      <Collapsible.Root open={expanded}>
        <Collapsible.Content css={{ transition: "height 0.15s ease" }}>
          <Flex flexDir="column" gap={2} pt={2} pr={4}>
            {symbology}
            {params && params.length > 0 && (
              <Flex gap={1} flexWrap="wrap" alignItems="center">
                {params.map((p) => (
                  <ParamChip
                    key={p.label}
                    label={p.label}
                    value={p.value}
                    colorScheme="purple"
                    maxValueWidth={p.maxValueWidth}
                  />
                ))}
              </Flex>
            )}
            {contextLayer && (
              <ContextLayerRow
                contextLayer={contextLayer}
                onLayerAction={onLayerAction}
              />
            )}
            {children}
          </Flex>
        </Collapsible.Content>
      </Collapsible.Root>
    </Flex>
  );
}

/**
 * Indented "within" row shown inside an expanded layer card when a contextual
 * sub-layer is active. e.g. "↳ within ■ Primary Forests (2001)"
 */
function ContextLayerRow(props: {
  contextLayer: LegendContextLayer;
  onLayerAction: LayerActionHandler;
}) {
  const { contextLayer, onLayerAction } = props;
  const { t } = useTranslation();

  return (
    <Flex flexDir="column" gap={1}>
      <Box h="1px" bg="border" mx={-4} />
      <Flex alignItems="center" gap={1.5} pl={3}>
        <ArrowBendDownRightIcon
          size={12}
          color="var(--chakra-colors-fg-muted)"
        />
        <Text fontSize="xs" color="fg.muted" fontStyle="italic" flexShrink={0}>
          {t("legend.layer.within")}
        </Text>
        {/* Colour swatch — stands in for a single-class layer's symbology.
            Multi-class layers render the full list below instead, where the
            same colour already leads the first row. */}
        {!contextLayer.symbology && (
          <Box
            w="10px"
            h="10px"
            borderRadius="2px"
            bg={contextLayer.color}
            flexShrink={0}
          />
        )}
        <Text fontSize="xs" truncate flex={1}>
          {contextLayer.title}
        </Text>
        <ButtonGroup
          variant="ghost"
          size="xs"
          gap={0}
          flexShrink={0}
          css={{ "& button": { h: 5, minW: 5 } }}
        >
          <LegendInfoButton entry={contextLayer} />
          <OpacityControl
            value={contextLayer.opacity}
            onValueChange={(value) =>
              onLayerAction({
                action: "opacity",
                payload: { id: contextLayer.id, opacity: value },
              })
            }
          >
            <IconButton
              aria-label={t("dashboards.map.contextOpacity", {
                layer: contextLayer.title,
              })}
            >
              <CircleHalfIcon />
            </IconButton>
          </OpacityControl>
        </ButtonGroup>
      </Flex>
      {contextLayer.symbology && (
        <Box pl={8} fontSize="xs">
          {contextLayer.symbology}
        </Box>
      )}
    </Flex>
  );
}
