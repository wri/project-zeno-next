/** The browsers whose settings the app can walk a user through. */
export type BrowserFamily = "chrome" | "edge" | "safari" | "other";

/**
 * The browser a user agent string names, for browser-specific help text.
 * Chromium browsers other than Chrome and Edge, and iOS browsers that are not
 * Safari, are "other": their settings differ from the ones the help names.
 */
export function browserFamily(userAgent: string): BrowserFamily {
  if (/\bEdg\//.test(userAgent)) return "edge";
  if (/\b(OPR|SamsungBrowser|CriOS|FxiOS|EdgiOS|Firefox)\//.test(userAgent)) {
    return "other";
  }
  if (/\bChrome\//.test(userAgent)) return "chrome";
  if (/\bVersion\/[\d.]+.*\bSafari\//.test(userAgent)) return "safari";
  return "other";
}
