// Every format goes to POST /api/custom_areas/upload, which parses and
// validates the contents (one area per feature or row). The browser checks
// only the type and the size; the size cap mirrors the backend's
// MAX_UPLOAD_BYTES.
export const UPLOAD_FILE_TYPES = [".geojson", ".json", ".csv", ".zip"];
export const MAX_FILE_SIZE_MB = 10;
export const MAX_FILE_SIZE = MAX_FILE_SIZE_MB * 1024 * 1024;

// The largest area a drawing can save, in square kilometers; the upload
// endpoint applies the same cap itself. There is no minimum: the backend
// accepts any size, so a small area is not refused here either.
export const MAX_AREA_KM2 = 10000;
