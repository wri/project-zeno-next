import { apiFetch } from "@/src/shared/api/api-client";

export async function readJson<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await apiFetch(path, init);

  if (!res.ok) {
    // Only a string is a message: FastAPI's validation 422 carries a list.
    // An object `detail` is `{ code, message }`: a code the client branches
    // on, and a message that is safe to show. Nothing is read from an object
    // without a non-empty `code` (for example `{ errors }`), so only a body
    // that opts in is ever shown. The message is optional.
    let detail: string | undefined;
    let code: string | undefined;
    try {
      const body = await res.json();
      const candidate = body?.detail ?? body?.error;
      if (typeof candidate === "string") {
        detail = candidate;
      } else if (candidate && !Array.isArray(candidate)) {
        if (typeof candidate.code === "string" && candidate.code) {
          code = candidate.code;
          if (typeof candidate.message === "string") {
            detail = candidate.message;
          }
        }
      }
    } catch {}
    throw Object.assign(
      new Error(detail || `Request failed: ${res.statusText}`),
      { status: res.status, detail, code }
    );
  }

  return res.json() as Promise<T>;
}

/** The HTTP status an error thrown by `readJson` carries, if any. */
export function httpStatus(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
}

/** The backend's `detail.code` on an error thrown by `readJson`, if any. */
export function httpCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && code ? code : undefined;
}

/** The backend's string `detail` on an error thrown by `readJson`, if any. */
export function httpDetail(error: unknown): string | undefined {
  const detail = (error as { detail?: unknown } | null)?.detail;
  return typeof detail === "string" && detail.trim() ? detail : undefined;
}
