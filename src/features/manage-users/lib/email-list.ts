import type { ManagedUser } from "./managed-user";

/** A pasted list of emails. */
interface EmailList {
  /** Lower-cased, each once, in the order pasted. */
  emails: string[];
  /**
   * Pieces with more than one "@": emails run together with no separator
   * between them. Where one ends and the next starts is a guess, so they
   * are not split; the person adds the separators.
   */
  glued: string[];
}

/** The form of an email that two emails are compared by. */
export const emailKey = (email: string) => email.toLowerCase();

// Spaces, new lines, commas and semicolons separate emails. Angle brackets,
// brackets and quotes do too, so "Ana Lima <ana@wri.org>" from a mail
// client gives the address; the name has no "@" and drops out.
const SEPARATORS = /[\s,;<>()[\]"']+/;

/**
 * Reads the emails out of pasted text. A full stop or colon at the end of a
 * piece is sentence punctuation, not part of the address.
 */
export function parseEmailList(text: string): EmailList {
  const emails = new Set<string>();
  const glued: string[] = [];
  for (const raw of text.split(SEPARATORS)) {
    const piece = emailKey(raw.replace(/[.:]+$/, ""));
    const ats = piece.split("@").length - 1;
    if (ats === 1) emails.add(piece);
    else if (ats > 1) glued.push(raw);
  }
  return { emails: [...emails], glued };
}

/** The listed emails that no loaded user has, in list order. */
export function emailsWithoutAccount(
  users: readonly ManagedUser[],
  emails: readonly string[]
): string[] {
  const known = new Set(users.map((u) => emailKey(u.email)));
  return emails.filter((e) => !known.has(e));
}
