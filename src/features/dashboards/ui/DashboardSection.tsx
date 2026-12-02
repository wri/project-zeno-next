import { useState } from "react";
import { Box, Flex, Heading, IconButton, Input, Text } from "@chakra-ui/react";
import {
  CaretDownIcon,
  DotsSixVerticalIcon,
  PencilSimpleIcon,
  ShapesIcon,
  XIcon,
} from "@phosphor-icons/react";

import InsightCaption from "@/app/components/InsightCaption";
import { useTranslation } from "@/src/shared/lib/i18n";
import type {
  DashboardSectionTemplate,
  DashboardSection as Section,
} from "../api/schemas";
import { templateLabelKey } from "../lib/analysis-templates";
import { useAnalysisTemplates } from "./dashboardQueries";
import DeleteSectionDialog from "./DeleteSectionDialog";
import { TEMPLATE_FILL, TEMPLATE_OUTLINE } from "./templateColors";
import { DROP_ZONE_ATTR } from "./useDrag";

// The rule a printed section opens with, drawn on its first element (the
// template banner, else the heading block) so it always travels with the
// heading and can never be stranded at the foot of a page.
const PRINT_RULE = {
  borderTop: "1px solid",
  borderTopColor: "#131619",
} as const;
// Never the last thing on a page, parted from its widgets.
const PRINT_HEADING_CSS = { breakAfter: "avoid" } as const;

/**
 * The lime strip that names the template a section was built from. Its own
 * component so the template registry is only fetched on a dashboard that
 * holds a templated section. A template the cards know reads in the app's
 * language from the catalog; another takes the registry's label (in the
 * profile's language) and, until that arrives or for a template the
 * registry no longer lists, the raw template name.
 */
function TemplateBanner({
  template,
  print,
}: {
  template: DashboardSectionTemplate;
  print: boolean;
}) {
  const { t } = useTranslation();
  const labelKey = templateLabelKey(template.name);
  const { data: templates } = useAnalysisTemplates(!labelKey);
  const label = labelKey
    ? t(labelKey)
    : (templates?.find((entry) => entry.name === template.name)?.label ??
      template.name);

  return (
    <Flex
      align="center"
      gap="1px"
      px="24px"
      py="4px"
      bg={TEMPLATE_FILL}
      borderBottom="1px solid"
      borderColor={TEMPLATE_OUTLINE}
      // 1px inside the panel's 8px corner, so the fill meets the outline.
      borderTopRadius={print ? 0 : "7px"}
      {...(print && PRINT_RULE)}
      css={print ? PRINT_HEADING_CSS : undefined}
    >
      <ShapesIcon size={16} color="rgba(19, 22, 25, 0.8)" aria-hidden />
      <Text
        px="4px"
        fontFamily="mono"
        fontSize="10px"
        lineHeight="16px"
        color="rgba(19, 22, 25, 0.8)"
        textTransform="uppercase"
        whiteSpace="nowrap"
        overflow="hidden"
        textOverflow="ellipsis"
      >
        {t("dashboards.section.templateBanner")}{" "}
        <Text as="span" fontWeight="medium">
          {label}
        </Text>
      </Text>
    </Flex>
  );
}

/**
 * The white panel one container of the dashboard renders in — a section, or
 * (with no `section`) the ungrouped top-level list. The page's grey is the
 * gutter between panels, never the ground a card floats on: that contrast is
 * what makes a section read as one band.
 *
 * A section adds a heading block — drag handle, collapse toggle, title,
 * provenance caption, then the agent's description as a subtitle — closed by
 * a full-width rule. The handle is a button, and the arrow keys on it move the
 * section one place up or down, so repositioning is not pointer-only.
 * Collapsing is view-only state, never persisted, so it can't race the agent's
 * own edits to the section.
 *
 * The owner can rename a section (the pencil, inline like a widget title)
 * and delete it (the X). Deleting a section that holds modules asks whether
 * they go with it or stay on the dashboard; an empty one goes at once.
 *
 * A section an analysis template built wears a lime outline and a banner
 * naming the template. The banner is its provenance, so it replaces the
 * agent's caption on the title row.
 *
 * In the export (`print`) there is no panel: the grey gutter that bands the
 * page on screen is white on paper, and a box is cut open wherever a page
 * breaks. A section opens with a rule above its heading (above its banner,
 * for a template) instead, its content flush with the document, and it is
 * always expanded: collapsing it would drop content from the document.
 */
export default function DashboardSection({
  section,
  /** Highlighted as the drop target of a drag in flight. */
  isDropTarget = false,
  /** The drop-zone identity the grid's drag hit-testing looks for. */
  dropZoneKey,
  isOwner = false,
  /** Pointer down on the drag handle — starts the grid's section drag. */
  onArmDrag,
  /**
   * Move the section one place up (`-1`) or down (`1`) — the keyboard route to
   * the same reorder the drag performs. At either end it is a no-op.
   */
  onMove,
  /** How many modules the section holds; decides whether a delete asks. */
  moduleCount = 0,
  onRename,
  onDelete,
  print = false,
  children,
}: {
  section: Section | null;
  isDropTarget?: boolean;
  dropZoneKey?: string;
  isOwner?: boolean;
  onArmDrag?: (event: React.PointerEvent) => void;
  onMove?: (delta: -1 | 1) => void;
  moduleCount?: number;
  onRename?: (title: string) => void;
  /** `deleteWidgets`: the section's modules go with it. */
  onDelete?: (deleteWidgets: boolean) => void;
  /** The export rendering (see `DashboardWidgetsGrid`). */
  print?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  // null = not editing; a string is the in-progress title draft.
  const [draft, setDraft] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const template = section?.template ?? null;
  const outline = template && !print ? TEMPLATE_OUTLINE : undefined;

  const commitRename = () => {
    const title = draft?.trim();
    setDraft(null);
    // The backend requires a title, so a blank draft keeps the old one.
    if (!title || title === section?.title) return;
    onRename?.(title);
  };

  return (
    <Flex
      flexDir="column"
      bg={isDropTarget ? "#F0F4FF" : "white"}
      borderRadius="8px"
      border={outline && "1px solid"}
      borderColor={outline}
      transition="background 0.12s ease"
      {...{ [DROP_ZONE_ATTR]: dropZoneKey }}
    >
      {template && <TemplateBanner template={template} print={print} />}
      <Flex
        flexDir="column"
        px={print ? 0 : "24px"}
        pt={print ? 0 : section ? "16px" : "24px"}
        pb={print ? 0 : "24px"}
        gap="16px"
      >
        {section && (
          <Flex
            flexDir="column"
            gap="12px"
            // The rule closes the whole heading block — title and description
            // together — so a collapsed section is just the title row.
            borderBottom={collapsed ? "none" : "1px solid"}
            borderColor="#E0E2E5"
            pb={collapsed ? 0 : "12px"}
            // A template section's banner carries the rule instead.
            {...(print && !template && PRINT_RULE)}
            pt={print ? (template ? "12px" : "16px") : undefined}
            css={print ? PRINT_HEADING_CSS : undefined}
          >
            <Flex align="center" gap="4px" minW={0}>
              {isOwner && onArmDrag && (
                <IconButton
                  // A button, not a bare icon: the drag needs a pointer, so the
                  // arrow keys on this control are the only way to reposition a
                  // section from the keyboard.
                  aria-label={t("dashboards.section.reposition.label")}
                  title={t("dashboards.section.reposition.title")}
                  size="2xs"
                  minW="20px"
                  h="20px"
                  variant="ghost"
                  color="fg.muted"
                  cursor="grab"
                  flexShrink={0}
                  onPointerDown={onArmDrag}
                  onKeyDown={(event) => {
                    const delta =
                      event.key === "ArrowUp"
                        ? -1
                        : event.key === "ArrowDown"
                          ? 1
                          : 0;
                    if (delta === 0 || !onMove) return;
                    // The arrows would scroll the page otherwise, and the
                    // section moving under a held key reads as the scroll.
                    event.preventDefault();
                    onMove(delta);
                  }}
                >
                  <DotsSixVerticalIcon size={16} />
                </IconButton>
              )}
              {!print && (
                <IconButton
                  aria-label={t(
                    collapsed
                      ? "dashboards.section.expand"
                      : "dashboards.section.collapse"
                  )}
                  title={t(
                    collapsed
                      ? "dashboards.section.expand"
                      : "dashboards.section.collapse"
                  )}
                  aria-expanded={!collapsed}
                  size="2xs"
                  minW="20px"
                  h="20px"
                  variant="ghost"
                  color="fg.muted"
                  flexShrink={0}
                  onClick={() => setCollapsed((value) => !value)}
                >
                  <CaretDownIcon
                    size={12}
                    style={{
                      transform: collapsed ? "rotate(-90deg)" : undefined,
                      transition: "transform 0.15s",
                    }}
                  />
                </IconButton>
              )}
              {draft !== null ? (
                <Input
                  flex="1"
                  minW={0}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") setDraft(null);
                  }}
                  autoFocus
                  aria-label={t("dashboards.section.titleInput")}
                  // The backend caps a section title at 100 characters.
                  maxLength={100}
                  variant="flushed"
                  fontSize="20px"
                  lineHeight="28px"
                  h="28px"
                />
              ) : (
                <Heading
                  as="h2"
                  flex="1"
                  minW={0}
                  fontSize="20px"
                  lineHeight="28px"
                  fontWeight="normal"
                  color="fg"
                  // The theme's globalCss gives every h2 a 16px margin-bottom,
                  // which would double the gap this block already sets.
                  mb="0"
                  wordBreak="break-word"
                >
                  {section.title}
                </Heading>
              )}
              {/* The section is the agent's, so it carries the same provenance
                caption an analysis does — parked at the end of the title row
                so it labels the block without interrupting the reading order
                from the title into the description. */}
              {!template && (
                <Box flexShrink={0}>
                  <InsightCaption />
                </Box>
              )}
              {isOwner && (onRename || onDelete) && (
                <Flex align="center" gap="4px" flexShrink={0} ml="8px">
                  {onRename && draft === null && (
                    <IconButton
                      aria-label={t("dashboards.section.rename")}
                      title={t("dashboards.section.rename")}
                      size="2xs"
                      variant="ghost"
                      color="fg.muted"
                      onClick={() => setDraft(section.title)}
                    >
                      <PencilSimpleIcon size={16} />
                    </IconButton>
                  )}
                  {onDelete && (
                    <IconButton
                      aria-label={t("dashboards.section.delete")}
                      title={t("dashboards.section.delete")}
                      size="2xs"
                      variant="ghost"
                      color="fg.muted"
                      onClick={() =>
                        moduleCount > 0 ? setConfirmOpen(true) : onDelete(false)
                      }
                    >
                      <XIcon size={16} />
                    </IconButton>
                  )}
                </Flex>
              )}
            </Flex>
            {section.description?.trim() && (
              /* The description sits under the title as the section's subtitle. */
              <Text
                fontSize="16px"
                lineHeight="24px"
                color="fg"
                wordBreak="break-word"
                hidden={collapsed}
              >
                {section.description}
              </Text>
            )}
          </Flex>
        )}
        {/* The whole panel is the drop zone, heading included: dropping on a
          section's title reads as "into this section". */}
        <Box hidden={collapsed}>{children}</Box>
      </Flex>
      {section && onDelete && (
        <DeleteSectionDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={section.title}
          moduleCount={moduleCount}
          onConfirm={onDelete}
        />
      )}
    </Flex>
  );
}
