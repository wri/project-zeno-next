import type {
  DatasetCardConfig,
  DatasetCardLayer,
} from "@/app/constants/datasets";
import type { DatasetDetails } from "@/src/entities/dataset";
import { DATASET_FACTS } from "@/app/utils/datasetMeta";

/** What a dataset's row and info modal show: its details and its card image. */
export interface DatasetCardInfo {
  dataset: DatasetDetails;
  /** The row's thumbnail (the dataset glyph when omitted) and the modal's picture. */
  img?: string;
}

/**
 * The details, with each fact they lack taken from the card. The agent sends
 * no facts, and an LGMS supporting layer declares only the ones it changes.
 */
export function withCardFacts(
  details: DatasetDetails,
  card: DatasetDetails | undefined
): DatasetDetails {
  const filled = { ...details };
  for (const { field } of DATASET_FACTS) filled[field] ??= card?.[field];
  return filled;
}

/**
 * A card's supporting layers (e.g. LGMS's LULUCF and agriculture): every
 * layer after `layers[0]`, which is the card's own default layer.
 */
export function supportingLayersOf(
  card: DatasetCardConfig
): DatasetCardLayer[] {
  return card.layers?.slice(1) ?? [];
}

/**
 * The info modal content for a card, or for one of its supporting layers.
 * A supporting layer carries its own copy and image, and takes the card's
 * facts where it has none. Any other name, the card's own default layer
 * included, shows the card.
 */
export function datasetCardInfo(
  card: DatasetCardConfig,
  layerName?: string
): DatasetCardInfo {
  const layer = supportingLayersOf(card).find((l) => l.name === layerName);
  if (!layer) return { dataset: card, img: card.img };

  return {
    dataset: withCardFacts(
      {
        dataset_name: layer.title ?? layer.name,
        summary: layer.summary,
        description: layer.description,
        cautions: layer.cautions,
        citation: layer.citation,
        cadence: layer.cadence,
        resolution: layer.resolution,
        geographic_coverage: layer.geographic_coverage,
        provider: layer.provider,
      },
      card
    ),
    img: layer.img,
  };
}
