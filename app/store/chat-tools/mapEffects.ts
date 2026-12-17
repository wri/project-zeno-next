/**
 * Whether a tool handler changes the map, or only adds its chat card.
 *
 * The map changes only from a turn the user sent on the map page. A turn
 * sent from a dashboard keeps its chat cards (area, dataset, imagery,
 * insight) and leaves the map, its layers and its camera as they are.
 */
export interface MapEffectOptions {
  /**
   * Required, so that a new caller decides whether the map changes: true
   * for a turn sent on the map page, false anywhere else.
   */
  applyToMap: boolean;
}
