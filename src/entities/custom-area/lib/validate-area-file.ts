import {
  MAX_FILE_SIZE,
  MAX_FILE_SIZE_MB,
  UPLOAD_FILE_TYPES,
} from "../model/upload-limits";
import type { Message } from "@/src/shared/lib/i18n";

/**
 * Checks a custom-area upload before it is sent: the single source of truth
 * for what the map and dashboard upload dialogs accept. Only the type and the
 * size are checked; the backend validates the contents of every format.
 * Returns the catalog's sentence for the problem (the UI words it), or null
 * for a file that can be sent.
 */
export function validateAreaFile(file: File): Message | null {
  const name = file.name.toLowerCase();
  if (!UPLOAD_FILE_TYPES.some((type) => name.endsWith(type))) {
    return {
      key: "areaUpload.error.unsupportedType",
      values: { types: UPLOAD_FILE_TYPES.join(", ") },
    };
  }
  if (file.size > MAX_FILE_SIZE) {
    return { key: "areaUpload.error.tooBig", values: { mb: MAX_FILE_SIZE_MB } };
  }
  if (file.size === 0) return { key: "areaUpload.error.empty" };
  return null;
}
