import type { FeatureCollection } from "geojson";
import { Layer, Source } from "react-map-gl/maplibre";

// Module-level so the source's `data` identity is stable across renders.
const EMPTY_COLLECTION: FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/** An empty MapLibre layer that marks where deck.gl draws the imagery (its `beforeId`). */
export function ImageryAnchor({ id }: { id: string }) {
  return (
    <Source id={`${id}-source`} type="geojson" data={EMPTY_COLLECTION}>
      <Layer id={id} type="line" paint={{}} />
    </Source>
  );
}
