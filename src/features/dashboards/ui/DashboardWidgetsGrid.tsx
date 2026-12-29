import { Fragment, useEffect, useMemo, useRef } from "react";
import { Box, type BoxProps, Flex, Text } from "@chakra-ui/react";

import { useAuthStore } from "@/src/entities/session";
import {
  useMessageText,
  useTranslation,
  type Message,
} from "@/src/shared/lib/i18n";
import type { Dashboard, DashboardWidget } from "../api/schemas";
import {
  computeSectionMove,
  widgetContainers,
  type WidgetContainer,
} from "../model/dashboard-sections";
import { computeWidgetMove } from "../model/widget-move";
import type { PendingInsightWidget } from "../model/pending-insight-widgets-store";
import {
  noteSource,
  topLevelWidgetSize,
  unresolvedPendingInsightWidgets,
  widgetText,
  withSize,
  withText,
  withWidgetTitle,
} from "../lib/widgets";
import {
  mapWidgetLayer,
  mapWidgetViewportBbox,
  type MapWidgetLayer,
} from "../lib/mapWidgets";
import {
  useDeleteWidget,
  useMoveSections,
  useMoveWidgets,
  useUpdateWidget,
} from "./dashboardQueries";
import { GRID_GAP_PX, TWO_COLUMN_QUERY } from "./gridLayout";
import type { AlertListWidgetProps } from "./alertListWidgetProps";
import DashboardAlertsWidget from "./DashboardAlertsWidget";
import DashboardFireAlertsWidget from "./DashboardFireAlertsWidget";
import DashboardInsightModule from "./DashboardInsightModule";
import DashboardPendingInsightCard from "./DashboardPendingInsightCard";
import DashboardSection from "./DashboardSection";
import DashboardWidgetCard from "./DashboardWidgetCard";
import DashboardTextWidgetCard from "./DashboardTextWidgetCard";
import DashboardWidgetBoundary from "./DashboardWidgetBoundary";
import DashboardWidgetDocument, {
  DashboardNoteDocument,
} from "./DashboardWidgetDocument";
import { usePendingInsightWidgets } from "./usePendingInsightWidget";
import { useDeleteSection, useRenameSection } from "./useSectionEdits";
import {
  DRAG_ITEM_ATTR,
  SECTION_ITEM_ATTR,
  SECTION_ZONE_ATTR,
  useDrag,
  type DragState,
} from "./useDrag";

/**
 * The body of a standalone (non-insight) grid item: the map layer for map
 * widgets, the markdown text for notes, or placeholder copy when the config
 * can't be rendered.
 */
interface StandaloneBody {
  map?: MapWidgetLayer;
  text?: string;
  placeholder?: Message;
}

/**
 * The live alert lists by widget type: one config shape, a card each (the
 * integrated alerts and the VIIRS fire alerts).
 */
const ALERT_LIST_CARDS = new Map<
  string,
  React.ComponentType<AlertListWidgetProps>
>([
  ["alerts", DashboardAlertsWidget],
  ["fire_alerts", DashboardFireAlertsWidget],
]);

function standaloneBody(widget: DashboardWidget): StandaloneBody {
  if (widget.widget_type === "map") {
    const map = mapWidgetLayer(widget.config);
    return map
      ? { map }
      : { placeholder: { key: "dashboards.widget.placeholder.map" } };
  }
  if (widget.widget_type === "text") {
    const text = widgetText(widget.config);
    return text
      ? { text }
      : { placeholder: { key: "dashboards.widget.placeholder.emptyNote" } };
  }
  return {
    placeholder: {
      key: "dashboards.widget.placeholder.unsupported",
      values: { type: widget.widget_type },
    },
  };
}

/**
 * Where an item is lifted from: its box relative to `within` — the grid,
 * whose container query makes it the containing block a lifted item is
 * positioned in — and the pointer's offset inside it.
 */
function liftFrom(
  event: React.PointerEvent,
  item: Element | null,
  within: Element | null
): Pick<DragState, "rect" | "grab"> {
  const box = item?.getBoundingClientRect();
  const bounds = within?.getBoundingClientRect();
  return {
    rect: {
      left: (box?.left ?? 0) - (bounds?.left ?? 0),
      top: (box?.top ?? 0) - (bounds?.top ?? 0),
      width: box?.width ?? 0,
      height: box?.height ?? 0,
    },
    grab: {
      x: event.clientX - (box?.left ?? 0),
      y: event.clientY - (box?.top ?? 0),
    },
  };
}

/**
 * The item in flight leaves the layout (its slot is the placeholder) and
 * keeps its measured box, so a map inside never resizes. `useDrag` moves and
 * shrinks it with a `transform`, around the grab point; the pick-up eases
 * into that from flat.
 */
function liftedProps({ rect, grab, dropped }: DragState): BoxProps {
  return {
    position: "absolute",
    _motionSafe: { animation: "dragLift 120ms ease" },
    // Dropped: the slot marks the landing spot until the data catches up.
    visibility: dropped ? "hidden" : undefined,
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    w: `${rect.width}px`,
    transformOrigin: `${grab.x}px ${grab.y}px`,
    opacity: 0.98,
    zIndex: 2000,
    pointerEvents: "none",
    boxShadow: "0 16px 32px rgba(19,22,25,0.22), 0 3px 8px rgba(19,22,25,0.14)",
  };
}

/** The item that just landed settles into its slot. */
function landedProps(onSettle: () => void): BoxProps {
  return {
    _motionSafe: { animation: "scale-in 150ms ease-out" },
    onAnimationEnd: onSettle,
  };
}

/** The dashed slot a lifted item would drop into. */
function DropSlot({ height, ...props }: { height: number } & BoxProps) {
  return (
    <Box
      minW={0}
      h={`${Math.max(height, 80)}px`}
      bg="#F0F4FF"
      border="2px dashed"
      borderColor="primary.solid"
      borderRadius="sm"
      aria-hidden
      {...props}
    />
  );
}

/** A single card's cell: half the row minus its share of the gap. */
const HALF_ROW = `calc(50% - ${GRID_GAP_PX / 2}px)`;

/** A grid item's flex basis: half a row for a single card, the whole row
    for a double one; one column below `TWO_COLUMN_QUERY`. Cells never grow,
    so a single card alone in a row keeps its half-row cell and the size
    toggle always has a visible effect. */
function cellCss(double: boolean) {
  return {
    flex: "1 1 100%",
    [TWO_COLUMN_QUERY]: { flex: `0 1 ${double ? "100%" : HALF_ROW}` },
  };
}

/**
 * One container's grid — the ungrouped top level, or one section's widgets.
 *
 * Cards flow in arrangement order into rows of at most two, per the design:
 * a wrapping flex list where every card is a sibling. That is what makes the
 * drop slot an exact preview — it takes a cell and every later card shifts
 * along.
 *
 * Items are keyed on `widget.id` — never fold position in, or React remounts
 * map widgets mid-drag (see DashboardWidgetsGrid.reorder.test.tsx).
 */
function ContainerGrid({
  dashboard,
  container,
  isOwner,
  drag,
  pending,
  landed,
  liftedRef,
  onDragStart,
  onSettle,
  print,
}: {
  dashboard: Dashboard;
  container: WidgetContainer;
  isOwner: boolean;
  drag: DragState | null;
  /** The widget that just landed, until its settle animation ends. */
  landed: string | null;
  /** Attached to the card in flight, which the drag moves via `transform`. */
  liftedRef: React.Ref<HTMLDivElement>;
  /**
   * Curated analyses on their way into this container, rendered as loading
   * cards after its widgets. Only the ungrouped top level ever has any: a
   * curated add lands as an ungrouped widget appended last, so its loading
   * card stands where the real one will. They are not in `container.widgets`
   * and carry no widget or drag-item identity, so the drag machinery (slot,
   * hit-test, renumbering) never sees them.
   */
  pending: PendingInsightWidget[];
  onDragStart: (event: React.PointerEvent, widget: DashboardWidget) => void;
  onSettle: () => void;
  /** The export rendering (see `DashboardWidgetsGrid`). */
  print: boolean;
}) {
  const { t } = useTranslation();
  const text = useMessageText();
  const updateWidget = useUpdateWidget(dashboard.id);
  const deleteWidget = useDeleteWidget(dashboard.id);

  const areaAoi = dashboard.aois[0];

  const isDropTarget = !!drag && drag.key === container.key;
  const slotBeforeId = isDropTarget ? drag.beforeId : null;
  // The slot takes the cell the card in flight would: its own span.
  const dragged = drag && dashboard.widgets.find((w) => w.id === drag.id);

  const toggleSize = (widget: DashboardWidget) =>
    updateWidget.mutate({
      widgetId: widget.id,
      patch: {
        config: withSize(
          widget.config,
          topLevelWidgetSize(widget) === "double" ? "single" : "double"
        ),
      },
    });

  const placeholder = (
    <DropSlot
      data-testid="widget-drop-slot"
      height={drag?.rect.height ?? 0}
      css={cellCss(!!dragged && topLevelWidgetSize(dragged) === "double")}
    />
  );

  const renderWidget = (widget: DashboardWidget) => {
    const size = topLevelWidgetSize(widget);
    const AlertList = ALERT_LIST_CARDS.get(widget.widget_type);
    // Insight and alert list widgets parse their own configs.
    const body =
      widget.widget_type === "insight" || AlertList
        ? null
        : standaloneBody(widget);
    const placeholderText = body?.placeholder && text(body.placeholder);
    const lifted = drag?.id === widget.id ? drag : null;
    const armDrag = (event: React.PointerEvent) => onDragStart(event, widget);
    // What a map or placeholder cell shows, on the dashboard and on paper.
    const standalone = {
      title:
        body?.map?.title ??
        (typeof widget.config.title === "string" ? widget.config.title : ""),
      map: body?.map,
      aoi: areaAoi,
      viewportBbox: body?.map
        ? mapWidgetViewportBbox(widget.config)
        : undefined,
      placeholder: placeholderText,
      isDouble: size === "double",
    };

    return (
      <Box
        key={widget.id}
        ref={lifted ? liftedRef : undefined}
        // The drop hit-test resolves its target from the DOM, so each item
        // names the widget it carries — except the one in flight, which can't
        // be a slot for itself.
        data-widget-id={widget.id}
        {...(lifted ? {} : { [DRAG_ITEM_ATTR]: widget.id })}
        minW={0}
        css={cellCss(size === "double")}
        borderRadius="sm"
        {...(lifted && liftedProps(lifted))}
        {...(landed === widget.id && landedProps(onSettle))}
      >
        <DashboardWidgetBoundary resetKey={JSON.stringify(widget.config)}>
          {widget.widget_type === "insight" ? (
            <DashboardInsightModule
              widget={widget}
              sectionTemplate={container.section?.template?.name}
              isOwner={isOwner}
              isDouble={size === "double"}
              print={print}
              onArmDrag={armDrag}
              onToggleSize={() => toggleSize(widget)}
              onUpdateConfig={(config) =>
                updateWidget.mutate({ widgetId: widget.id, patch: { config } })
              }
              onRemove={() => deleteWidget.mutate(widget.id)}
            />
          ) : AlertList ? (
            <AlertList
              widget={widget}
              print={print}
              areaAoi={areaAoi}
              isOwner={isOwner}
              isDouble={size === "double"}
              onArmDrag={armDrag}
              onToggleSize={() => toggleSize(widget)}
              onRename={(name) =>
                updateWidget.mutate({
                  widgetId: widget.id,
                  patch: { config: withWidgetTitle(widget.config, name) },
                })
              }
              onRemove={() => deleteWidget.mutate(widget.id)}
            />
          ) : widget.widget_type === "text" ? (
            print ? (
              <DashboardNoteDocument
                text={body?.text ?? null}
                source={noteSource(widget.config)}
                placeholder={placeholderText ?? null}
              />
            ) : (
              <DashboardTextWidgetCard
                text={body?.text ?? null}
                source={noteSource(widget.config)}
                placeholder={placeholderText ?? null}
                isOwner={isOwner}
                isDouble={standalone.isDouble}
                onArmDrag={armDrag}
                onToggleSize={() => toggleSize(widget)}
                onSaveText={(next) =>
                  updateWidget.mutate({
                    widgetId: widget.id,
                    patch: { config: withText(widget.config, next) },
                  })
                }
                onRemove={() => deleteWidget.mutate(widget.id)}
              />
            )
          ) : print ? (
            <DashboardWidgetDocument {...standalone} />
          ) : (
            <DashboardWidgetCard
              {...standalone}
              removeMode="widget"
              isOwner={isOwner}
              onArmDrag={armDrag}
              onToggleSize={() => toggleSize(widget)}
              onRename={
                standalone.placeholder
                  ? undefined
                  : (name) =>
                      updateWidget.mutate({
                        widgetId: widget.id,
                        patch: { config: withWidgetTitle(widget.config, name) },
                      })
              }
              onRemove={() => deleteWidget.mutate(widget.id)}
            />
          )}
        </DashboardWidgetBoundary>
      </Box>
    );
  };

  // Loading cards for analyses on their way in, after every persisted widget.
  // Full width, like a fresh insight widget, so each is its own row.
  const renderPending = () =>
    pending.map((entry) => (
      <Box key={`pending:${entry.key}`} minW={0} css={cellCss(true)}>
        <DashboardPendingInsightCard pending={entry} isOwner={isOwner} />
      </Box>
    ));

  if (container.widgets.length === 0) {
    if (isDropTarget) return placeholder;
    // A top level with nothing persisted yet can still be showing an analysis
    // on its way in; that is the only content it has.
    if (pending.length > 0) {
      return (
        <Flex wrap="wrap" gap={4} align="flex-start">
          {renderPending()}
        </Flex>
      );
    }
    // An empty top level is only on screen mid-drag, as the panel the dragged
    // widget can be put back into — it just holds the space.
    return container.section ? (
      <Text fontSize="14px" color="fg.muted">
        {t("dashboards.section.empty")}
      </Text>
    ) : (
      <Box minH="48px" />
    );
  }

  return (
    <Flex wrap="wrap" gap={`${GRID_GAP_PX}px`} align="flex-start">
      {container.widgets.map((widget) => (
        <Fragment key={widget.id}>
          {slotBeforeId === widget.id && placeholder}
          {renderWidget(widget)}
        </Fragment>
      ))}
      {/* "After everything" — the one slot that follows no card. */}
      {isDropTarget && slotBeforeId === null && placeholder}
      {renderPending()}
    </Flex>
  );
}

/**
 * The dashboard's widgets, grouped into their containers: the ungrouped
 * top-level list first, then one panel per section (`widgetContainers` does
 * the grouping — the API's flat `widgets` is never a render order on its own).
 *
 * Two drags live here. A widget drag can cross containers: a widget dropped
 * in a section is a `section_id` PATCH alongside the renumbering of both
 * containers (`computeWidgetMove`). A section drag reorders the panels
 * themselves (`computeSectionMove`); the top-level panel always stays first.
 *
 * `print` is the export rendering (the report route): a read-only document,
 * even for the owner, with no curated analyses mid-add and no empty sections.
 * Widgets drop their boxes, and sections their panels: each opens with a rule
 * above its heading instead, which paginates where a box would be cut open.
 */
export default function DashboardWidgetsGrid({
  dashboard,
  print = false,
}: {
  dashboard: Dashboard;
  print?: boolean;
}) {
  const userId = useAuthStore((s) => s.userId);
  const isOwner = !print && !!userId && userId === dashboard.user_id;
  const moveWidgets = useMoveWidgets(dashboard.id);
  const moveSections = useMoveSections(dashboard.id);
  const renameSection = useRenameSection(dashboard.id);
  const deleteSection = useDeleteSection(dashboard.id);

  // Read by the drop callbacks, which outlive the render that created them.
  const containersRef = useRef<WidgetContainer[]>([]);
  // Lifted items are positioned inside this box.
  const gridRef = useRef<HTMLDivElement>(null);

  const drag = useDrag({
    onDrop: (widgetId, slot) => {
      const containers = containersRef.current;
      const target = containers.find((c) => c.key === slot.key);
      if (!target) return false;
      // The slot's index counts the container without the dragged widget,
      // which is what `computeWidgetMove` expects.
      const ids = target.widgets
        .map((widget) => widget.id)
        .filter((id) => id !== widgetId);
      const at = slot.beforeId ? ids.indexOf(slot.beforeId) : -1;
      const patches = computeWidgetMove(
        containers,
        widgetId,
        slot.key,
        at === -1 ? ids.length : at
      );
      if (patches.length > 0) moveWidgets.mutate(patches);
      return patches.length > 0;
    },
  });

  const sectionDrag = useDrag({
    attrs: { zone: SECTION_ZONE_ATTR, item: SECTION_ITEM_ATTR },
    tilt: 1,
    onDrop: (sectionId, slot) => {
      const ids = containersRef.current.flatMap((c) =>
        c.section && c.section.id !== sectionId ? [c.section.id] : []
      );
      const at = slot.beforeId ? ids.indexOf(slot.beforeId) : -1;
      const patches = computeSectionMove(
        dashboard.sections,
        sectionId,
        at === -1 ? ids.length : at
      );
      if (patches.length > 0) moveSections.mutate(patches);
      return patches.length > 0;
    },
  });

  const dragState = drag.state;
  const sectionState = sectionDrag.state;

  // A dropped drag ends once the dashboard reflects the move (the optimistic
  // update, or its rollback), so the item lands straight in its new slot.
  const { finish: finishDrag } = drag;
  const { finish: finishSectionDrag } = sectionDrag;
  useEffect(() => {
    finishDrag();
    finishSectionDrag();
  }, [dashboard, finishDrag, finishSectionDrag]);

  // Curated analyses on their way onto this dashboard render as loading cards
  // at the end of the ungrouped top level, where the backend will append the
  // real widget. Entries already superseded by a refetched widget are dropped
  // here rather than shown twice.
  const pendingEntries = usePendingInsightWidgets(dashboard.id);
  const pendingCards = useMemo(
    () =>
      print
        ? []
        : unresolvedPendingInsightWidgets(pendingEntries, dashboard.widgets),
    [print, pendingEntries, dashboard.widgets]
  );

  // A drag keeps every container on screen, the empty ones included: the panel
  // a widget was lifted out of has to stay somewhere it can go back to. So
  // does a pending analysis: its loading card needs the top-level panel even
  // when every persisted widget is sectioned.
  const containers = useMemo(
    () =>
      widgetContainers(dashboard, {
        keepEmptySections: isOwner,
        keepEmptyTopLevel: !!dragState || pendingCards.length > 0,
      }),
    [dashboard, isOwner, dragState, pendingCards.length]
  );
  useEffect(() => {
    containersRef.current = containers;
  });
  const sections = containers.flatMap((c) => (c.section ? [c.section] : []));

  // The keyboard route to the same reorder: the arrow keys on a section's
  // handle move it one place. `from + delta` is already the target index in the
  // list without the section itself, which is what `computeSectionMove` counts
  // — and at either end it clamps to where the section is, so nothing is
  // written.
  const moveSection = (from: number, delta: -1 | 1) => {
    const section = sections[from];
    if (!section) return;
    const patches = computeSectionMove(
      dashboard.sections,
      section.id,
      from + delta
    );
    if (patches.length > 0) moveSections.mutate(patches);
  };

  return (
    <Box
      ref={gridRef}
      css={{ containerType: "inline-size", containerName: "widgets-grid" }}
    >
      {/* Panels read as bands of the page: the grey gutter between them is the
          only grey a widget ever sits next to. */}
      <Flex
        direction="column"
        // On paper the sections' rules part them, so they need air instead.
        gap={print ? "40px" : "12px"}
        align="stretch"
        {...{ [SECTION_ZONE_ATTR]: "sections" }}
      >
        {containers.map((container) => {
          const section = container.section;
          const lifted =
            section && sectionState?.id === section.id ? sectionState : null;
          return (
            <Fragment key={container.key}>
              {section && sectionState?.beforeId === section.id && (
                <DropSlot
                  data-testid="section-drop-slot"
                  height={sectionState.rect.height}
                  borderRadius="8px"
                />
              )}
              <Box
                ref={lifted ? sectionDrag.liftedRef : undefined}
                data-section-id={section?.id}
                {...(section && !lifted
                  ? { [SECTION_ITEM_ATTR]: section.id }
                  : {})}
                {...(lifted && liftedProps(lifted))}
                {...(section &&
                  sectionDrag.landed === section.id &&
                  landedProps(sectionDrag.settle))}
              >
                <DashboardSection
                  section={section}
                  isOwner={isOwner}
                  print={print}
                  isDropTarget={!!dragState && dragState.key === container.key}
                  dropZoneKey={container.key}
                  onMove={
                    section
                      ? (delta) => moveSection(sections.indexOf(section), delta)
                      : undefined
                  }
                  moduleCount={container.widgets.length}
                  onRename={
                    section
                      ? (title) =>
                          renameSection.mutate({ sectionId: section.id, title })
                      : undefined
                  }
                  onDelete={
                    section
                      ? (deleteWidgets) =>
                          deleteSection.mutate({
                            sectionId: section.id,
                            deleteWidgets,
                          })
                      : undefined
                  }
                  onArmDrag={
                    section
                      ? (event) => {
                          const next = sections[sections.indexOf(section) + 1];
                          sectionDrag.start(event, {
                            id: section.id,
                            key: "sections",
                            // The slot opens where the section was.
                            beforeId: next?.id ?? null,
                            ...liftFrom(
                              event,
                              (event.currentTarget as HTMLElement).closest(
                                "[data-section-id]"
                              ),
                              gridRef.current
                            ),
                          });
                        }
                      : undefined
                  }
                >
                  <ContainerGrid
                    dashboard={dashboard}
                    container={container}
                    isOwner={isOwner}
                    drag={dragState}
                    landed={drag.landed}
                    liftedRef={drag.liftedRef}
                    pending={container.section ? [] : pendingCards}
                    print={print}
                    onSettle={drag.settle}
                    onDragStart={(event, widget) => {
                      const next =
                        container.widgets[
                          container.widgets.indexOf(widget) + 1
                        ];
                      drag.start(event, {
                        id: widget.id,
                        key: container.key,
                        // The slot opens where the card was.
                        beforeId: next?.id ?? null,
                        ...liftFrom(
                          event,
                          (event.currentTarget as HTMLElement).closest(
                            "[data-widget-id]"
                          ),
                          gridRef.current
                        ),
                      });
                    }}
                  />
                </DashboardSection>
              </Box>
            </Fragment>
          );
        })}
        {/* "After everything" — the slot below the last section. */}
        {sectionState && sectionState.beforeId === null && (
          <DropSlot
            data-testid="section-drop-slot"
            height={sectionState.rect.height}
            borderRadius="8px"
          />
        )}
      </Flex>
    </Box>
  );
}
