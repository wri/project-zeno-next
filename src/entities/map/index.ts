/**
 * Public API of the `map` entity (FSD slice).
 *
 * Boundary layers (global vector-tile collections of candidate areas, with
 * their styling constants) and the imagery payload the agent writes to state.
 * Consumers import ONLY from this barrel.
 */
export {
  CONCESSION_FILL_OPACITY,
  CONCESSION_STYLES,
  selectLayerOptions,
} from "./model/boundary-layers";
export type {
  BoundaryLayerInfo,
  ConcessionStyle,
  LayerId,
  LayerName,
} from "./model/boundary-layers";
export type { ImageryInfo, ImageryProvider } from "./model/imagery";
