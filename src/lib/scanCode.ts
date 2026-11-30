/** The ticket's scan code (ruling 14 Nov 2026, FLAG 4): eight characters of
 * Crockford base32, read the way the server reads it — case forgiven, I and L
 * as 1, O as 0. The server normalises again; this only decides whether a
 * scanned or typed text is a code to resolve or an id to open directly. */

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE = new RegExp(`^[${ALPHABET}]{8}$`);

export function normaliseScanCode(text: string): string | null {
  const read = text.trim().toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');
  return CODE.test(read) ? read : null;
}

export function isScanCode(text: string): boolean {
  return normaliseScanCode(text) !== null;
}
