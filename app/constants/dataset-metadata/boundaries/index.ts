// The info text of the map's boundary layers, for their (i) buttons. Each file
// names the dataset whose text it holds: the one its layer's tiles come from
// (`sourceLayer` in src/entities/map). The text was copied from GNW's metadata
// API on 2026-12-14 and edited for display in the app (formatting and clear
// errors). It lives here until the backend serves it. Administrative Areas
// (GADM) has no text in the API, so it has no file.

export { INDIGENOUS_LANDS_METADATA } from "./indigenous-lands";
export { KEY_BIODIVERSITY_AREAS_METADATA } from "./key-biodiversity-areas";
export { LOGGING_CONCESSIONS_METADATA } from "./logging-concessions";
export { MINING_CONCESSIONS_METADATA } from "./mining-concessions";
export { OIL_PALM_CONCESSIONS_METADATA } from "./oil-palm-concessions";
export { PROTECTED_AREAS_METADATA } from "./protected-areas";
export { RSPO_OIL_PALM_CONCESSIONS_METADATA } from "./rspo-oil-palm-concessions";
export { WOOD_FIBER_CONCESSIONS_METADATA } from "./wood-fiber-concessions";
