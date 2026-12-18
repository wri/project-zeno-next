import type { UploadRequirements } from "../model/upload-requirements";
import type { Message } from "@/src/shared/lib/i18n";

/**
 * Checks a custom-area upload before it is sent, against the rules the
 * backend publishes: the single check for what the map and dashboard upload
 * dialogs accept. Only the type and the size are checked; the backend
 * validates the contents of every format. Returns the catalog's sentence for
 * the problem (the UI words it), or null for a file that can be sent.
 */
export function validateAreaFile(
  file: File,
  requirements: UploadRequirements
): Message | null {
  const name = file.name.toLowerCase();
  if (!requirements.extensions.some((type) => name.endsWith(type))) {
    return {
      key: "areaUpload.error.unsupportedType",
      values: { types: requirements.extensions.join(", ") },
    };
  }
  if (file.size > requirements.maxFileBytes) {
    return {
      key: "areaUpload.error.tooBig",
      values: { mb: requirements.maxFileMb },
    };
  }
  if (file.size === 0) return { key: "areaUpload.error.empty" };
  return null;
}
