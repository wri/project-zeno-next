import { VIIRS_FEATURE_FLAG } from "@/src/shared/lib/feature-flags";
import type { MessageKey } from "@/src/shared/lib/i18n";

/**
 * The Near real-time monitoring template's registry name: its alerts chart
 * carries the pills (the Analyses pane's does not). The alerts banner applies
 * it to add an alerts list, and the alerts menu to unlock alert emails.
 */
export const NRT_MONITORING = "nrt-monitoring";

/**
 * The fires near real-time monitoring template's registry name (PZB-1756):
 * a VIIRS fire alerts chart, the fire alerts list beside its map, and
 * imagery. The backend lists it to every client; the cards gate it.
 */
export const FIRES_NRT_MONITORING = "fires-nrt-monitoring";

/**
 * The areas the fire alerts list covers (project-zeno
 * `FIRE_ALERTS_SUBTYPES`), as the subtypes of each source.
 */
const FIRE_ALERTS_AREAS: Readonly<Record<string, readonly string[]>> = {
  gadm: [
    "country",
    "state-province",
    "district-county",
    "municipality",
    "locality",
    "neighbourhood",
  ],
  wdpa: ["protected-area"],
  kba: ["key-biodiversity-area"],
  landmark: ["indigenous-and-community-land"],
  custom: ["custom-area"],
};

/**
 * A card in the "Add an analysis template" row (Figma node 3938:12209).
 * `name` is the backend registry name (`GET /api/analysis-templates`), which
 * is what the card applies. `labelKey` is the design's copy, as a catalog key.
 */
export interface AnalysisTemplateCard {
  name: string;
  labelKey: MessageKey;
  /** Thumbnail under /public. */
  image: string;
  /** Offered only with this `?ff=` flag on. */
  featureFlag?: string;
  /**
   * Offered only on a dashboard whose area is of one of the subtypes listed
   * for its source: the areas the template's data covers.
   */
  areas?: Readonly<Record<string, readonly string[]>>;
}

/** The line above the template cards, in the footer and the Analyses pane. */
export const ANALYSIS_TEMPLATES_BLURB: MessageKey =
  "dashboards.templates.blurb";

/**
 * The template cards, in display order. Only the templates the backend
 * registers belong here; the design's other cards (land cover, …) wait for
 * their registry entries.
 */
export const ANALYSIS_TEMPLATE_CARDS: readonly AnalysisTemplateCard[] = [
  {
    name: NRT_MONITORING,
    labelKey: "dashboards.templates.nrtMonitoring",
    image: "/analysis_template_nrt_monitoring.jpg",
  },
  {
    name: FIRES_NRT_MONITORING,
    labelKey: "dashboards.templates.firesNrtMonitoring",
    image: "/analysis_template_fires_nrt_monitoring.jpg",
    featureFlag: VIIRS_FEATURE_FLAG,
    areas: FIRE_ALERTS_AREAS,
  },
  {
    name: "post-2020-forest-loss",
    labelKey: "dashboards.templates.post2020ForestLoss",
    image: "/analysis_template_post_2020_forest_loss.jpg",
  },
  {
    name: "forest-loss-drivers",
    labelKey: "dashboards.templates.forestLossDrivers",
    image: "/analysis_template_forest_loss_drivers.jpg",
  },
];

/**
 * Whether a card is offered: its flag is on, and the dashboard's area (the
 * one a template uses, its first) is one its data covers. A card with an
 * area rule is not offered without an area.
 */
export function isTemplateCardOffered(
  card: AnalysisTemplateCard,
  {
    enabledFlags,
    aoi,
  }: {
    enabledFlags: ReadonlySet<string>;
    aoi?: { source: string; subtype: string };
  }
): boolean {
  if (card.featureFlag && !enabledFlags.has(card.featureFlag)) return false;
  const { areas } = card;
  if (!areas) return true;
  return !!aoi && !!areas[aoi.source]?.includes(aoi.subtype);
}

/** The card for template `name`; undefined for a template without one. */
function templateCard(name: string): AnalysisTemplateCard | undefined {
  return ANALYSIS_TEMPLATE_CARDS.find((card) => card.name === name);
}

/**
 * The cards offered on a dashboard whose first area is `aoi`
 * (`isTemplateCardOffered`): the one owner of that rule.
 */
export function offeredTemplateCards(
  enabledFlags: ReadonlySet<string>,
  aoi?: { source: string; subtype: string }
): AnalysisTemplateCard[] {
  return ANALYSIS_TEMPLATE_CARDS.filter((card) =>
    isTemplateCardOffered(card, { enabledFlags, aoi })
  );
}

/**
 * A template's name in the app's language: the card's catalog key for a
 * template the cards know, else undefined and the caller falls back to the
 * backend's label (which follows the profile language, not the app's).
 */
export function templateLabelKey(name: string): MessageKey | undefined {
  return templateCard(name)?.labelKey;
}

/**
 * `building`: this template's request is in flight; `disabled`: another
 * template's is, and two requests would make two sections.
 */
export type TemplateStatus = "idle" | "building" | "disabled";

export function templateStatus(
  name: string,
  pending: readonly string[]
): TemplateStatus {
  if (pending.includes(name)) return "building";
  return pending.length > 0 ? "disabled" : "idle";
}

/** What decides whether a template's add button is offered. */
export interface TemplateOfferInputs {
  /** The viewer owns the dashboard, and it has an area for a template to use. */
  canAdd: boolean;
  /**
   * The backend's template registry; undefined while it loads or when it
   * failed, and then nothing is offered: a button that fails is worse than
   * none.
   */
  templateNames: readonly string[] | undefined;
  /** The templates being applied to this dashboard right now. */
  pendingTemplates: readonly string[];
}

/**
 * Whether a single add button outside the template cards (the alerts banner,
 * the alerts menu) offers template `name`, and in which state; undefined when
 * it offers nothing.
 */
export function templateOffer(
  name: string,
  { canAdd, templateNames, pendingTemplates }: TemplateOfferInputs
): TemplateStatus | undefined {
  if (!canAdd || !templateNames?.includes(name)) return undefined;
  return templateStatus(name, pendingTemplates);
}

/**
 * The toast for a template request that failed, keyed on the statuses the
 * endpoint documents, as catalog keys. Mapped by status rather than read from
 * the message: a 422 for bad args carries a list of validation errors, not a
 * string. A 422 for an area the analysis cannot use carries the code
 * `area_too_small`, which says what to do next.
 */
export function templateErrorMessage(error: unknown): {
  titleKey: MessageKey;
  descriptionKey: MessageKey;
} {
  const status = (error as { status?: number } | null)?.status;
  if (
    status === 422 &&
    (error as { code?: unknown } | null)?.code === "area_too_small"
  ) {
    return {
      titleKey: "dashboards.templates.error.title",
      descriptionKey: "dashboards.templates.error.areaTooSmall",
    };
  }
  switch (status) {
    case 422:
      return {
        titleKey: "dashboards.templates.error.title",
        descriptionKey: "dashboards.templates.error.invalid",
      };
    case 404:
      return {
        titleKey: "dashboards.templates.error.title",
        descriptionKey: "dashboards.templates.error.notFound",
      };
    case 502:
      return {
        titleKey: "dashboards.templates.error.data.title",
        descriptionKey: "dashboards.templates.error.data",
      };
    default:
      return {
        titleKey: "dashboards.templates.error.title",
        descriptionKey: "dashboards.tryAgain",
      };
  }
}
