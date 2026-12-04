/** A failed download in words (floor walk 4 Dec 2026, F13): why, and what to
 * do — never "could not be fetched (401)". */
export function fetchFailureWords(what: string, status: number): string {
  if (status === 401) return `Your sign-in has ended, so ${what} could not be opened. Sign in again, then try once more.`;
  if (status === 403) return `Your sign-in can't open ${what}: it belongs to a shop you're not signed in to, or your role doesn't allow it. Switch to the shop it belongs to, or ask a shop admin.`;
  if (status === 404) return `${cap(what)} isn't made for this batch yet, or it belongs to a shop you're not signed in to.`;
  if (status >= 500) return `The server could not make ${what} just now. Try again in a minute; if it keeps failing, tell Teaky support.`;
  return `${cap(what)} could not be opened (the server answered ${status}). Try again; if it keeps failing, tell Teaky support.`;
}

function cap(text: string): string {
  return text ? `${text[0]!.toUpperCase()}${text.slice(1)}` : text;
}
