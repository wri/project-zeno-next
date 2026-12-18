import { useCallback, useRef, useState } from "react";
import { useQueryClient, type UseQueryResult } from "@tanstack/react-query";

import { USER_AOIS_QUERY_KEY } from "@/src/entities/user-aoi";
import {
  AreaUploadError,
  uploadCustomAreasFile,
  useUploadRequirements,
  validateAreaFile,
  type UploadRequirements,
} from "@/src/entities/custom-area";

import type { Message } from "@/src/shared/lib/i18n";

import type { UploadedAreas } from "../model/uploaded-areas";

export interface AreaUploadErrorState {
  /**
   * The sentence above the details: a catalog message the dropzone words in
   * the language on show, or the backend's own text, kept as sent.
   */
  message: Message | string;
  /** Per-row problems the backend reported for a rejected file. */
  details: string[];
}

export interface AreaUpload {
  /** The upload rules the backend publishes, which every check uses. */
  requirements: UseQueryResult<UploadRequirements>;
  file: File | null;
  error: AreaUploadErrorState | null;
  isUploading: boolean;
  /**
   * Checks and selects a file; an invalid file leaves nothing selected. A
   * no-op until the upload rules have loaded (the drop zone is disabled).
   */
  selectFile: (file: File) => void;
  /** Drops the selected file and any error. No-op while uploading. */
  clear: () => void;
  /**
   * Uploads the selected file, which creates one area per feature or row.
   * Resolves `undefined` on failure (the error is in `error`) or when an
   * upload is already in flight, so a double click cannot create duplicates.
   */
  upload: () => Promise<UploadedAreas | undefined>;
}

/**
 * State and actions for uploading custom areas from a file, shared by every
 * upload entry point. Map-free: callers decide what to do with the result.
 * The upload rules are fetched only while `enabled` (the dialog is open).
 */
export function useAreaUpload({ enabled = true } = {}): AreaUpload {
  const queryClient = useQueryClient();
  const requirementsQuery = useUploadRequirements(enabled);
  const requirements = requirementsQuery.data;

  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<AreaUploadErrorState | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  // A ref, not state: the guard must hold between a click and the re-render.
  const uploadingRef = useRef(false);

  const selectFile = useCallback(
    (next: File) => {
      if (uploadingRef.current || !requirements) return;
      const problem = validateAreaFile(next, requirements);
      setFile(problem ? null : next);
      setError(problem ? { message: problem, details: [] } : null);
    },
    [requirements]
  );

  const clear = useCallback(() => {
    if (uploadingRef.current) return;
    setFile(null);
    setError(null);
  }, []);

  const upload = useCallback(async (): Promise<UploadedAreas | undefined> => {
    if (uploadingRef.current || !file) return;
    uploadingRef.current = true;
    setIsUploading(true);
    setError(null);

    try {
      const { areas } = await uploadCustomAreasFile(file);
      queryClient.invalidateQueries({ queryKey: USER_AOIS_QUERY_KEY });
      return areas;
    } catch (err) {
      console.error("Upload error:", err);
      setError(uploadErrorState(err));
      return;
    } finally {
      // After a failure the file must be fixed before a retry, so go back to
      // the drop zone, which shows the errors.
      setFile(null);
      uploadingRef.current = false;
      setIsUploading(false);
    }
  }, [file, queryClient]);

  return {
    requirements: requirementsQuery,
    file,
    error,
    isUploading,
    selectFile,
    clear,
    upload,
  };
}

/** The dropzone's error for a failed upload. */
function uploadErrorState(err: unknown): AreaUploadErrorState {
  if (!(err instanceof AreaUploadError) || err.kind === "unknown") {
    return { message: { key: "areaUpload.error.uploadFailed" }, details: [] };
  }
  if (err.kind === "server") return { message: err.message, details: [] };
  return { message: { key: "areaUpload.error.fixRows" }, details: err.details };
}
