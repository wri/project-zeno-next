import { Fragment, useEffect, useId, useRef, useState } from "react";
import {
  Box,
  Button,
  ButtonGroup,
  chakra,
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
import { Tooltip } from "@/src/shared/ui/tooltip";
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
  SceneThumbnail,
  type Sentinel2Request,
} from "@/src/features/imagery";
import { previewSentinel2 } from "@/app/store/sentinel2Captures";

const FOCUS_RING = {
  outline: "2px solid",
  outlineColor: "neutral.600",
  outlineOffset: "2px",
};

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
    /**
     * Moves focus to a control outside the entry. Called before an action
     * that removes the whole entry (the last capture, or all imagery), so
     * focus does not fall back to the page.
     */
    focusOutside?: () => void;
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
    onLayerAction,
    expanded = false,
    onToggleExpand,
    focusOutside,
  } = props;

  const requestImagery = (request: Sentinel2Request) =>
    onLayerAction({ action: "imagery-request", payload: { request } });

  // "Collapse state as default" (Figma) — captures expand on demand.
  const [capturesOpen, setCapturesOpen] = useState(false);
  // Tie each toggle to what it opens (aria-controls), and the captures
  // toggle to its "3 captures · 1 area" summary (aria-describedby).
  const bodyId = useId();
  const listId = useId();
  const countId = useId();

  const radioGroupRef = useRef<HTMLDivElement>(null);
  // The capture just removed from the list, until the list no longer has it.
  const removedIdRef = useRef<string | null>(null);

  const removeCapture = (layerId: string) => {
    if (captures.length === 1) {
      focusOutside?.();
    } else {
      removedIdRef.current = layerId;
    }
    onLayerAction({ action: "imagery-remove", payload: { id: layerId } });
  };

  // The removed row's button is gone, so focus moves to the radio of the
  // capture now on the map rather than falling back to the page.
  useEffect(() => {
    const removedId = removedIdRef.current;
    if (!removedId || captures.some((c) => c.layerId === removedId)) return;
    removedIdRef.current = null;
    const liveId = captures.find((c) => c.live)?.layerId;
    const radios =
      radioGroupRef.current?.querySelectorAll<HTMLInputElement>(
        "input[type=radio]"
      ) ?? [];
    Array.from(radios)
      .find((radio) => radio.value === liveId)
      ?.focus();
  }, [captures]);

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
        <Flex gap={1} alignItems="center" fontSize="sm" flex={1} minW={0}>
          <Heading as="h3" size="sm" m={0} minW={0}>
            <chakra.button
              type="button"
              display="flex"
              alignItems="center"
              gap={1}
              maxW="100%"
              cursor="pointer"
              rounded="4px"
              _focusVisible={FOCUS_RING}
              aria-expanded={expanded}
              aria-controls={bodyId}
              onClick={onToggleExpand}
            >
              <Flex
                as="span"
                aria-hidden
                w="14px"
                h="14px"
                alignItems="center"
                justifyContent="center"
                flexShrink={0}
                css={{
                  transform: expanded ? "rotate(0deg)" : "rotate(-90deg)",
                  transition: "transform 0.15s ease",
                }}
              >
                <CaretDownIcon size={12} />
              </Flex>
              <Text as="span" truncate>
                {title}
              </Text>
            </chakra.button>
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
              Imagery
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
              <IconButton aria-label={`About ${metadata.title}`}>
                <InfoIcon />
              </IconButton>
            </ImageryInfoDialog>
          ) : (
            info && <LayerInfoButton info={info} label={`About ${title}`} />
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
            <IconButton aria-label="Imagery opacity">
              <CircleHalfIcon />
            </IconButton>
          </OpacityControl>
          <Tooltip
            content="Remove all imagery"
            variant="dark"
            positioning={{ placement: "top" }}
            showArrow
          >
            <IconButton
              aria-label="Remove all imagery"
              onClick={() => {
                focusOutside?.();
                onLayerAction({ action: "remove", payload: { id } });
              }}
            >
              <XIcon />
            </IconButton>
          </Tooltip>
        </ButtonGroup>
      </Flex>

      {/* Collapsible body */}
      <Collapsible.Root open={expanded} ids={{ content: bodyId }}>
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
              {(params.length > 0 || sentinel2) && (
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
                      <Button
                        variant="plain"
                        size="xs"
                        h="20px"
                        px={1}
                        fontSize="xs"
                        color="primary.500"
                        textDecoration="underline"
                        aria-label="Edit imagery date, window and cloud cover"
                      >
                        Edit
                      </Button>
                    </ImageryFilterPopover>
                  )}
                </Flex>
              )}
              {note && <Text fontSize="xs">{note}</Text>}
              {captures.length > 0 && (
                <>
                  <Box h="1px" bg="border" mx={-4} />
                  {/* Captures summary row — toggles the captures list */}
                  <chakra.button
                    type="button"
                    display="flex"
                    alignItems="center"
                    justifyContent="space-between"
                    w="100%"
                    minH={6}
                    cursor="pointer"
                    rounded="4px"
                    _focusVisible={FOCUS_RING}
                    onClick={() => setCapturesOpen((prev) => !prev)}
                    aria-expanded={capturesOpen}
                    aria-controls={listId}
                    aria-label="Captures"
                    aria-describedby={countId}
                  >
                    <Flex alignItems="center" gap={1}>
                      <ArrowBendDownRightIcon
                        size={12}
                        color="var(--chakra-colors-fg-muted)"
                      />
                      <Text
                        as="span"
                        id={countId}
                        fontFamily="mono"
                        fontSize="10px"
                        color="neutral.500"
                      >
                        {captures.length} capture
                        {captures.length === 1 ? "" : "s"} · {areaCount} area
                        {areaCount === 1 ? "" : "s"}
                      </Text>
                    </Flex>
                    <Box
                      as="span"
                      aria-hidden
                      color="neutral.500"
                      css={{
                        transform: capturesOpen
                          ? "rotate(180deg)"
                          : "rotate(0deg)",
                        transition: "transform 0.15s ease",
                      }}
                    >
                      <CaretDownIcon size={12} />
                    </Box>
                  </chakra.button>
                  <Collapsible.Root
                    open={capturesOpen}
                    ids={{ content: listId }}
                  >
                    <Collapsible.Content
                      css={{ transition: "height 0.15s ease" }}
                    >
                      <RadioGroup.Root
                        ref={radioGroupRef}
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
                        aria-label="Capture shown on the map"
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
                                  onRemove={() =>
                                    removeCapture(capture.layerId)
                                  }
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
  onRemove,
}: {
  capture: ImageryLegendCapture;
  onRemove: () => void;
}) {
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
        aria-label={`Remove capture: ${[capture.dateLabel, capture.metaLabel]
          .filter(Boolean)
          .join(", ")}`}
        onClick={onRemove}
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

  // Decorative: the text beside it names the capture. Inside a capture's
  // radio label, its alt text would open every radio's name.
  return (
    <Box
      aria-hidden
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
          >
            IMAGERY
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
          {searching ? CAPTURE_STATUS_COPY.searching.panel : "Updating mosaic…"}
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
          Fetching new imagery for this view…
        </Text>
      </Flex>
    </Flex>
  );
}
