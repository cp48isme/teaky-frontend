/** Fired on the window after the proposals panel has read the proposals (a
 * propose, a decision, a load), so the floor nav's waiting count re-reads
 * without a page load (rev 48 walk, 30 Nov 2026, item 7). Its own module:
 * the layout and the panel import each other's things otherwise. */
export const PROPOSALS_CHANGED_EVENT = 'teaky:proposals-changed';
