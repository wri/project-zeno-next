import { useEffect, useState, type ReactNode } from "react";
import {
  Button,
  ButtonGroup,
  Flex,
  Input,
  Popover,
  Spinner,
  Text,
} from "@chakra-ui/react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { todayIso } from "@/src/shared/lib/iso-date";
import {
  CLOUD_OPTIONS,
  FIRST_SCENE_DATE,
  SORT_LABELS,
  SORT_OPTIONS,
  WINDOW_OPTIONS,
  type SceneSort,
  type Sentinel2Request,
} from "../model/request";
import { SCENE_LIMITS } from "../model/scenes";
import {
  CAPTURE_STATUS_COPY,
  EDIT_ADDS_CAPTURE_NOTE,
} from "../model/status-copy";
import { droppedByLimits, type SceneSearchResult } from "../api/find-scenes";

const PREVIEW_DEBOUNCE_MS = 400;

function previewText(result: SceneSearchResult): string {
  const sceneCount = result.scenes.length;
  switch (result.status) {
    case "no_scenes":
      return CAPTURE_STATUS_COPY.no_scenes.panel;
    case "too_large":
      return CAPTURE_STATUS_COPY.too_large.panel;
    case "error":
      return CAPTURE_STATUS_COPY.error.panel;
    case "ok":
      return droppedByLimits(result)
        ? `${result.found} scenes found, the best ${sceneCount} are shown`
        : `${sceneCount} scene${sceneCount === 1 ? "" : "s"} in range`;
  }
}

/** Mono label above a control, as on the legend chips. */
function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <Text fontFamily="mono" fontSize="10px" color="#737C94" mb="6px">
      {children}
    </Text>
  );
}

function Segmented<T extends string | number>(props: {
  label: string;
  options: readonly T[];
  // Any number: the agent can set values the menu does not list, and then
  // no option shows as selected.
  value: string | number;
  format: (value: T) => string;
  onChange: (value: T) => void;
}) {
  const { label, options, value, format, onChange } = props;
  return (
    <ButtonGroup size="xs" attached variant="outline" w="100%" role="group">
      {options.map((option) => (
        <Button
          key={option}
          flex={1}
          fontFamily="mono"
          fontSize="11px"
          aria-pressed={option === value}
          aria-label={`${label} ${format(option)}`}
          {...(option === value
            ? {
                bg: "primary.50",
                color: "primary.700",
                borderColor: "primary.300",
              }
            : {})}
          onClick={() => onChange(option)}
        >
          {format(option)}
        </Button>
      ))}
    </ButtonGroup>
  );
}

/**
 * The imagery legend's Edit popover: date, search window and cloud limit for
 * the live capture's area. While the user changes them, a debounced search
 * previews how many scenes the map would show. "Show imagery" adds a new
 * capture (the old one stays in the captures list); Cancel changes nothing.
 */
export function ImageryFilterPopover(props: {
  request: Sentinel2Request;
  onApply: (request: Sentinel2Request) => void;
  preview: (request: Sentinel2Request) => Promise<SceneSearchResult>;
  children: ReactNode;
}) {
  const { request, onApply, preview, children } = props;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(request);
  // The last preview and the draft it was for: the line shows "Searching"
  // until a result for the current draft arrives.
  const [previewed, setPreviewed] = useState<{
    draft: Sentinel2Request;
    result: SceneSearchResult;
  } | null>(null);
  const result = previewed?.draft === draft ? previewed.result : null;

  useEffect(() => {
    if (!open || !draft.targetDate) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      preview(draft).then((next) => {
        if (!cancelled) setPreviewed({ draft, result: next });
      });
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, draft, preview]);

  const today = todayIso();
  const dateValid =
    draft.targetDate >= FIRST_SCENE_DATE && draft.targetDate <= today;
  const set = (patch: Partial<Sentinel2Request>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  return (
    <Popover.Root
      open={open}
      onOpenChange={(e) => {
        // Each opening starts from the live capture's values. Not an effect
        // on `request`: the legend rebuilds it on every layer change, which
        // would wipe the user's edits while the popover is open.
        if (e.open) setDraft(request);
        setOpen(e.open);
      }}
      positioning={{
        placement: "top",
        strategy: "fixed",
        hideWhenDetached: true,
      }}
      size="xs"
      lazyMount
      unmountOnExit
    >
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Positioner>
        <Popover.Content w="290px">
          <Popover.Arrow>
            <Popover.ArrowTip />
          </Popover.Arrow>
          <Popover.Body display="flex" flexDir="column" gap={3} p={3}>
            <div>
              <FieldLabel>DATE</FieldLabel>
              <Flex gap={2}>
                <Input
                  type="date"
                  size="xs"
                  flex={1}
                  aria-label="Imagery date"
                  min={FIRST_SCENE_DATE}
                  max={today}
                  value={draft.targetDate}
                  onChange={(e) => set({ targetDate: e.target.value })}
                />
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => set({ targetDate: today })}
                >
                  Latest
                </Button>
              </Flex>
              {!dateValid && (
                <Text fontSize="10px" color="fg.error" mt={1}>
                  Pick a date from {FIRST_SCENE_DATE} to today.
                </Text>
              )}
            </div>
            <div>
              <FieldLabel>WINDOW</FieldLabel>
              <Segmented
                label="Window"
                options={WINDOW_OPTIONS}
                value={draft.windowDays}
                format={(v) => `±${v} d`}
                onChange={(windowDays) => set({ windowDays })}
              />
            </div>
            <div>
              <FieldLabel>MAX CLOUD COVER</FieldLabel>
              <Segmented
                label="Max cloud cover"
                options={CLOUD_OPTIONS}
                value={draft.maxCloudCover}
                format={(v) => `${v}%`}
                onChange={(maxCloudCover) => set({ maxCloudCover })}
              />
            </div>
            <div>
              <FieldLabel>ON TOP</FieldLabel>
              <Segmented
                label="On top"
                options={SORT_OPTIONS}
                value={draft.sort}
                format={(v: SceneSort) => SORT_LABELS[v]}
                onChange={(sort) => set({ sort })}
              />
            </div>
            <Flex
              alignItems="center"
              gap={1.5}
              minH="18px"
              fontSize="xs"
              color="fg.muted"
              aria-live="polite"
            >
              {!result ? (
                <>
                  <Spinner size="xs" />
                  <Text>{CAPTURE_STATUS_COPY.searching.card}</Text>
                </>
              ) : (
                <>
                  <MagnifyingGlassIcon />
                  <Text>{previewText(result)}</Text>
                </>
              )}
            </Flex>
            <Text fontSize="10px" color="fg.muted" mt={-2}>
              Up to {SCENE_LIMITS.maxScenes} scenes,{" "}
              {draft.sort === "cloud"
                ? "the least cloudy of the window first."
                : "the nearest to the date first."}
            </Text>
            <Text fontSize="xs" color="fg.muted">
              {EDIT_ADDS_CAPTURE_NOTE}
            </Text>
            <Flex justifyContent="flex-end" gap={2}>
              <Button
                size="xs"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                size="xs"
                colorPalette="primary"
                disabled={!dateValid}
                onClick={() => {
                  onApply(draft);
                  setOpen(false);
                }}
              >
                Show imagery
              </Button>
            </Flex>
          </Popover.Body>
        </Popover.Content>
      </Popover.Positioner>
    </Popover.Root>
  );
}
