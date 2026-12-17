import { Fragment, useState } from "react";
import {
  Box,
  Button,
  ButtonGroup,
  Collapsible,
  Flex,
  Heading,
  IconButton,
  RadioGroup,
  Spinner,
  Text,
} from "@chakra-ui/react";
import {
  ArrowBendDownRightIcon,
  CaretDownIcon,
  CircleHalfIcon,
  InfoIcon,
  PolygonIcon,
  XIcon,
} from "@phosphor-icons/react";
import { LayerInfoButton } from "@/src/shared/ui/LayerInfoButton";
import { OpacityControl } from "@/src/shared/ui/legend-primitives/OpacityControl";
import { ImageryInfoDialog } from "./ImageryInfoDialog";
import type {
  CaptureThumbnail,
  ImageryLegendCapture,
  ImageryLegendGroup,
  LayerActionHandler,
} from "./types";
import { ParamChip } from "@/src/shared/ui/ParamChip";
import {
  CAPTURE_STATUS_COPY,
  ImageryFilterPopover,
  PlanetMonthPopover,
  SceneThumbnail,
  type Sentinel2Request,
} from "@/src/features/imagery";
import { previewSentinel2 } from "@/app/store/sentinel2Captures";
import { i18n, useMessageText, useTranslation } from "@/src/shared/lib/i18n";

// The chip row's Edit link, the trigger of both imagery Edit popovers. A plain
// element, not a component: Popover.Trigger asChild clones it and merges its ref.
function editButton(ariaLabel: string) {
  return (
    <Button
      variant="plain"
      size="xs"
      h="20px"
      px={1}
      fontSize="xs"
      color="primary.500"
      textDecoration="underline"
      aria-label={ariaLabel}
    >
      {i18n.t("legend.imagery.edit")}
    </Button>
  );
}

/**
 * The "Satellite Imagery" legend section: one entry grouping every Sentinel-2
 * capture on the map (Figma node 1473:8288). Header controls act on the whole
 * group; the collapsed-by-default captures list picks the one capture on the
 * map.
 * While the agent rebuilds a mosaic the body collapses to an updating state.
 */
export function ImageryLegendEntry(
  props: ImageryLegendGroup & {
    onLayerAction: LayerActionHandler;
    expanded?: boolean;
    onToggleExpand?: () => void;
  }
) {
  const {
    id,
    title,
    subtitle,
    opacity,
    params,
    info,
    note,
    metadata,
    imageDate,
    captures,
    areaCount,
    updating,
    thumbnailUrl,
    sentinel2,
    planet,
    onLayerAction,
    expanded = false,
    onToggleExpand,
  } = props;
  const { t } = useTranslation();

  const requestImagery = (request: Sentinel2Request) =>
    onLayerAction({ action: "imagery-request", payload: { request } });

  // "Collapse state as default" (Figma) — captures expand on demand.
  const [capturesOpen, setCapturesOpen] = useState(false);

  // Captures grouped by area, preserving capture order (newest first).
  const areaGroups: { areaLabel: string; captures: ImageryLegendCapture[] }[] =
    [];
  for (const capture of captures) {
    const group = areaGroups.find((g) => g.areaLabel === capture.areaLabel);
    if (group) {
      group.captures.push(capture);
    } else {
      areaGroups.push({ areaLabel: capture.areaLabel, captures: [capture] });
    }
  }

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
          {/* IMAGERY badge — secondary/200 per Figma */}
          <Flex
            h="16px"
            px="5px"
            alignItems="center"
            rounded="4px"
            bg="#F0F9B9"
            flexShrink={0}
          >
            <Text
              fontFamily="mono"
              fontSize="9px"
              lineHeight="16px"
              color="#23271A"
              textTransform="uppercase"
            >
              {t("legend.imagery.badge")}
            </Text>
          </Flex>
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
          {metadata ? (
            <ImageryInfoDialog metadata={metadata} imageDate={imageDate}>
              <IconButton
                aria-label={t("infoTooltip.about", { about: metadata.title })}
              >
                <InfoIcon />
              </IconButton>
            </ImageryInfoDialog>
          ) : (
            info && (
              <LayerInfoButton
                info={info}
                label={t("infoTooltip.about", { about: title })}
              />
            )
          )}
          <OpacityControl
            value={opacity}
            onValueChange={(value) =>
              onLayerAction({
                action: "opacity",
                payload: { id, opacity: value },
              })
            }
          >
            <IconButton
              aria-label={t("dashboards.map.contextOpacity", { layer: title })}
            >
              <CircleHalfIcon />
            </IconButton>
          </OpacityControl>
          <IconButton
            aria-label={t("legend.imagery.remove")}
            onClick={() => onLayerAction({ action: "remove", payload: { id } })}
          >
            <XIcon />
          </IconButton>
        </ButtonGroup>
      </Flex>

      {/* Collapsible body */}
      <Collapsible.Root open={expanded}>
        <Collapsible.Content css={{ transition: "height 0.15s ease" }}>
          {updating ? (
            <UpdatingBody searching={!!sentinel2} />
          ) : (
            <Flex flexDir="column" gap={2} pt={2} pr={4}>
              {/* Summary row: thumbnail + source/rendering label */}
              <Flex gap={2} alignItems="center" pl={3}>
                <ImageryThumbnail
                  src={thumbnailUrl}
                  thumbnail={props.thumbnail}
                  size={32}
                  captioned
                />
                <Text fontSize="xs" color="#44505A" truncate>
                  {subtitle}
                </Text>
              </Flex>
              {(params.length > 0 || sentinel2 || planet) && (
                <Flex gap={1} flexWrap="wrap" alignItems="center">
                  {params.map((p) => (
                    <ParamChip
                      key={p.label}
                      label={p.label}
                      value={p.value}
                      colorScheme="purple"
                      bg="white"
                      maxValueWidth={p.maxValueWidth}
                    />
                  ))}
                  {sentinel2 && (
                    <ImageryFilterPopover
                      request={sentinel2.request}
                      onApply={requestImagery}
                      preview={previewSentinel2}
                    >
                      {editButton(t("legend.imagery.edit.sentinel2"))}
                    </ImageryFilterPopover>
                  )}
                  {planet && (
                    <PlanetMonthPopover
                      month={planet.month}
                      onApply={(month) =>
                        onLayerAction({
                          action: "imagery-planet-month",
                          payload: { id: planet.layerId, month },
                        })
                      }
                    >
                      {editButton(t("legend.imagery.edit.planet"))}
                    </PlanetMonthPopover>
                  )}
                </Flex>
              )}
              {note && <Text fontSize="xs">{note}</Text>}
              {captures.length > 0 && (
                <>
                  <Box h="1px" bg="border" mx={-4} />
                  {/* Captures summary row — toggles the captures list */}
                  <Flex
                    alignItems="center"
                    justifyContent="space-between"
                    cursor="pointer"
                    onClick={() => setCapturesOpen((prev) => !prev)}
                    role="button"
                    aria-expanded={capturesOpen}
                    aria-label={t(
                      capturesOpen
                        ? "legend.imagery.captures.collapse"
                        : "legend.imagery.captures.expand"
                    )}
                  >
                    <Flex alignItems="center" gap={1}>
                      <ArrowBendDownRightIcon
                        size={12}
                        color="var(--chakra-colors-fg-muted)"
                      />
                      <Text fontFamily="mono" fontSize="10px" color="#737C94">
                        {t("legend.imagery.captures.summary", {
                          captures: captures.length,
                          areas: areaCount,
                        })}
                      </Text>
                    </Flex>
                    <Box
                      as="span"
                      color="#737C94"
                      css={{
                        transform: capturesOpen
                          ? "rotate(180deg)"
                          : "rotate(0deg)",
                        transition: "transform 0.15s ease",
                      }}
                    >
                      <CaretDownIcon size={12} />
                    </Box>
                  </Flex>
                  <Collapsible.Root open={capturesOpen}>
                    <Collapsible.Content
                      css={{ transition: "height 0.15s ease" }}
                    >
                      <RadioGroup.Root
                        value={captures.find((c) => c.live)?.layerId ?? null}
                        onValueChange={({ value }) => {
                          if (!value) return;
                          onLayerAction({
                            action: "imagery-select",
                            payload: { id: value },
                          });
                        }}
                        size="sm"
                        colorPalette="primary"
                        aria-label={t("legend.imagery.captures.shown")}
                        display="flex"
                        flexDir="column"
                        gap="10px"
                        pl={4}
                        pt={1}
                        pb={1}
                      >
                        {areaGroups.map((group, index) => (
                          <Fragment key={group.areaLabel}>
                            {index > 0 && <Box h="1px" bg="border" />}
                            <Flex flexDir="column" gap="6px">
                              <Flex gap={1} alignItems="center">
                                <PolygonIcon size={14} color="#3A4048" />
                                <Text
                                  fontSize="10px"
                                  fontWeight="semibold"
                                  color="#3A4048"
                                >
                                  {group.areaLabel}
                                </Text>
                              </Flex>
                              {group.captures.map((capture) => (
                                <CaptureRow
                                  key={capture.layerId}
                                  capture={capture}
                                  onLayerAction={onLayerAction}
                                />
                              ))}
                            </Flex>
                          </Fragment>
                        ))}
                      </RadioGroup.Root>
                    </Collapsible.Content>
                  </Collapsible.Root>
                </>
              )}
            </Flex>
          )}
        </Collapsible.Content>
      </Collapsible.Root>
    </Flex>
  );
}

/** One capture (mosaic) row in the captures radio group. */
function CaptureRow({
  capture,
  onLayerAction,
}: {
  capture: ImageryLegendCapture;
  onLayerAction: LayerActionHandler;
}) {
  const { t } = useTranslation();
  return (
    <Flex alignItems="center" gap={2} w="100%" pl={2}>
      <RadioGroup.Item
        value={capture.layerId}
        display="flex"
        alignItems="center"
        justifyContent="space-between"
        flex={1}
        minW={0}
        gap={2}
        cursor="pointer"
      >
        <RadioGroup.ItemHiddenInput />
        <Flex gap={2} alignItems="center" minW={0}>
          <ImageryThumbnail
            src={capture.thumbnailUrl}
            thumbnail={capture.thumbnail}
            size={24}
          />
          <Flex flexDir="column" gap="2px" minW={0}>
            {/* Only the weight marks the capture on the map: the others are
                choices, not disabled, so they keep a 4.5:1 contrast. */}
            <Text
              fontSize="xs"
              fontWeight={capture.live ? "semibold" : "normal"}
              color="neutral.600"
              truncate
            >
              {capture.dateLabel}
            </Text>
            <Text
              fontFamily="mono"
              fontSize="10px"
              color="neutral.500"
              truncate
            >
              {capture.metaLabel}
            </Text>
          </Flex>
        </Flex>
        <RadioGroup.ItemIndicator flexShrink={0} />
      </RadioGroup.Item>
      <IconButton
        variant="ghost"
        size="2xs"
        minW={6}
        h={6}
        flexShrink={0}
        color="neutral.500"
        aria-label={t("legend.imagery.captures.remove", {
          date: capture.dateLabel,
        })}
        onClick={() =>
          onLayerAction({
            action: "imagery-remove",
            payload: { id: capture.layerId },
          })
        }
      >
        <XIcon size={14} />
      </IconButton>
    </Flex>
  );
}

/**
 * Imagery preview with the Figma "IMAGERY" caption strip on the 32px summary
 * variant: the best scene cropped to the area (client-rendered imagery), or
 * one tile of a tiler mosaic. Falls back to the imagery placeholder when
 * there is nothing to show (or the image fails to load).
 */
function ImageryThumbnail(props: {
  src?: string;
  thumbnail?: CaptureThumbnail;
  size: number;
  captioned?: boolean;
}) {
  const { src, thumbnail, size, captioned } = props;
  const { t } = useTranslation();

  return (
    <Box
      position="relative"
      w={`${size}px`}
      h={`${size}px`}
      rounded={captioned ? "4px" : "6px"}
      overflow="hidden"
      bg="#E0E2E5"
      flexShrink={0}
    >
      <SceneThumbnail
        scenes={thumbnail?.scenes ?? []}
        bounds={thumbnail?.bounds}
        src={src}
        size={size}
      />
      {captioned && (
        <Flex
          position="absolute"
          bottom={0}
          left={0}
          right={0}
          h="8px"
          alignItems="center"
          justifyContent="center"
          bg="rgba(15, 27, 36, 0.8)"
        >
          <Text
            fontFamily="mono"
            fontSize="6px"
            color="white"
            letterSpacing="0.03px"
            textTransform="uppercase"
          >
            {t("legend.imagery.badge")}
          </Text>
        </Flex>
      )}
    </Box>
  );
}

/**
 * Body shown while the agent is rebuilding the mosaic (Figma 1473:8197), or
 * while the browser searches the scenes of a client-rendered capture.
 */
function UpdatingBody({ searching = false }: { searching?: boolean }) {
  const { t } = useTranslation();
  const text = useMessageText();
  return (
    <Flex flexDir="column" gap={2} pt={2} pr={4}>
      <Flex gap={2} alignItems="center" pl={3}>
        <Box
          w="32px"
          h="32px"
          rounded="4px"
          bg="#F4F5F6"
          border="1px solid"
          borderColor="#E0E2E5"
          flexShrink={0}
        />
        <Text fontSize="xs" color="#737C94">
          {searching
            ? text(CAPTURE_STATUS_COPY.searching.panel)
            : t("legend.imagery.updating")}
        </Text>
      </Flex>
      <Flex
        alignItems="center"
        gap={2}
        px={2}
        py="6px"
        rounded="4px"
        bg="#F4F5F6"
      >
        <Spinner size="xs" color="#737C94" />
        <Text fontSize="10px" color="#3A4048">
          {t("legend.imagery.fetching")}
        </Text>
      </Flex>
    </Flex>
  );
}
