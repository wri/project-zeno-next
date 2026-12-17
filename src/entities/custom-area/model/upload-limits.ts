// The largest area a drawing can save, in square kilometers; the upload
// endpoint applies the same cap itself. There is no minimum: the backend
// accepts any size, so a small area is not refused here either. PZB-1630
// replaces this with the published requirements.
export const MAX_AREA_KM2 = 10000;
