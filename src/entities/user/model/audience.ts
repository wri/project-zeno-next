import type { Option } from "@/src/shared/lib/data-table";

// Staff, consultants and the backend contractor. Subdomains count too.
const INTERNAL_EMAIL_DOMAINS = [
  "wri.org",
  "wriconsultant.org",
  "developmentseed.org",
];

/** Whether a person works on GNW (internal) or uses it (external). */
export type Audience = "internal" | "external";

export const AUDIENCE_LABELS: Record<Audience, string> = {
  internal: "Internal",
  external: "External",
};

export const AUDIENCE_OPTIONS: Option<Audience>[] = [
  { value: "internal", label: AUDIENCE_LABELS.internal },
  { value: "external", label: AUDIENCE_LABELS.external },
];

/** Internal when the email's domain is one of ours or a subdomain of one. */
export function audienceOf(email: string): Audience {
  const domain = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  const internal = INTERNAL_EMAIL_DOMAINS.some(
    (d) => domain === d || domain.endsWith(`.${d}`)
  );
  return internal ? "internal" : "external";
}
