import { z } from "zod";

/**
 * The rules `POST /api/custom_areas/upload` enforces, as published by
 * `GET /api/custom_areas/upload/requirements`. Only what the dialog shows or
 * checks is kept: the backend's notes and labels are English only, so the
 * dialog words the rules itself from these numbers.
 */
export const UploadRequirementsSchema = z
  .object({
    formats: z.array(z.object({ extensions: z.array(z.string()) })),
    max_file_bytes: z.number(),
    max_areas: z.number(),
    max_area_km2: z.number(),
  })
  .transform((wire) => ({
    extensions: wire.formats.flatMap((format) => format.extensions),
    maxFileBytes: wire.max_file_bytes,
    maxFileMb: wire.max_file_bytes / (1024 * 1024),
    maxAreas: wire.max_areas,
    maxAreaKm2: wire.max_area_km2,
  }));

export type UploadRequirements = z.output<typeof UploadRequirementsSchema>;
