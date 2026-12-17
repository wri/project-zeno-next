import { englishT, type MessageKey } from "@/src/shared/lib/i18n";

/**
 * Application-specific error thrown by any analysis adapter.
 * Carries a user-facing `messageKey` to display in the UI (`message` is its
 * English, for logs), while adapter-level diagnostic context (status, url,
 * method) is kept on the error so callers can log it without leaking
 * infrastructure details to the user.
 */
export class AnalysisError extends Error {
  readonly messageKey: MessageKey;
  readonly status: number | undefined;
  readonly url: string | undefined;
  readonly method: string | undefined;

  constructor(
    messageKey: MessageKey,
    options?: {
      status?: number;
      url?: string;
      method?: string;
      cause?: unknown;
    }
  ) {
    super(englishT(messageKey), { cause: options?.cause });
    this.name = "AnalysisError";
    this.messageKey = messageKey;
    this.status = options?.status;
    this.url = options?.url;
    this.method = options?.method;
  }
}

/**
 * The analysis job itself reached the terminal `failed` status — the backend
 * accepted and ran it, but could not produce a result for this area/dataset
 * (typically its upstream analytics call gave up). Its own class, apart from
 * the transport/HTTP failures the adapter throws, so callers can show "not
 * available for this area" rather than "something went wrong". The backend
 * exposes no failure text, so there is nothing more specific to carry.
 */
export class AnalysisJobFailedError extends AnalysisError {
  readonly jobId: string;

  constructor(jobId: string) {
    super("analysis.run.unavailable");
    this.name = "AnalysisJobFailedError";
    this.jobId = jobId;
  }
}

/** What to tell the user about a run that ended in `error`. */
export const analysisErrorKey = (error: Error): MessageKey =>
  error instanceof AnalysisError ? error.messageKey : "analysis.run.failed";
