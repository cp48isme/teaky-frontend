/** Every page opens with its sentence (rev 49 dispatch, 30 Nov 2026, item 3):
 * one line under each page title saying what the page is for and who uses
 * it — the same component on every page. The sentences are the Teaky Floor
 * Guide's "What it is / Who" lines as Clayton ruled them on 30 Nov 2026
 * (night), verbatim; a page the Guide does not name keeps a PROVISIONAL line
 * written from the record, marked `provisional: true`, and this module is
 * the one place to replace it. The settings pages have no title of their own
 * (the tab is the title), so their sentence sits under the tab bar. */

export type PageKey =
  | 'orders'
  | 'batches'
  | 'batch'
  | 'push-out'
  | 'held'
  | 'proposals'
  | 'stocked-goods'
  | 'products'
  | 'floor'
  | 'whereabouts'
  | 'settings-company'
  | 'settings-team'
  | 'settings-admin'
  | 'settings-floor'
  | 'settings-notifications'
  | 'settings-integrations'
  | 'settings-stripe'
  | 'settings-audit-trail'
  | 'settings-portals'
  | 'settings-hotel-orders'
  | 'portals';

export interface PageSentenceWords {
  /** What the page is for (the Guide's line carries who uses it too). */
  what: string;
  /** Who uses it, when the Guide's line does not already say. */
  who?: string;
  /** True until the Guide names this page; the line is CC's, from the record. */
  provisional?: boolean;
}

export const PAGE_SENTENCES: Record<PageKey, PageSentenceWords> = {
  orders: { what: 'Every line from every channel, the moment it arrives. For anyone asking what has come in and what it waits on.' },
  batches: { what: 'The press schedule: pooled lines grouped by stock into runs of 24. For whoever decides what prints next.' },
  batch: { what: 'One batch in full: its lines, what goes with it, its actions, its proposals, its record.' },
  'push-out': { what: 'The one confirmed decision that sends a batch to the press and to DocketManager.' },
  proposals: { what: 'Asking before doing: an action with a reason, applied when a person approves it.' },
  held: { what: 'Lines that cannot move yet, grouped by who clears them.' },
  'stocked-goods': { what: 'The pick list: catalogue items picked from the shelf and shipped, never printed.' },
  products: { what: 'The product library and its stock rulings, with who ruled what.' },
  floor: { what: "This device's station: scan each batch ticket when it arrives and when it leaves." },
  'settings-company': { what: "The shop's name, mark and contact details; the reply-to on every invitation." },
  'settings-team': { what: 'Invite people and set what they see.' },
  'settings-admin': { what: 'Members, roles, and the ledger of every admin act.' },
  'settings-audit-trail': { what: 'Every recorded act on the shop, newest first.' },
  // Provisional — the Guide does not name these pages yet.
  whereabouts: { what: 'Where one order went: its units, their scans, the pushes to Docket, and what it still waits on.', who: 'Anyone asked "where is it?"', provisional: true },
  'settings-floor': { what: 'How the floor behaves: how Batches opens, where the bridge writes files, which customers get which tags.', who: 'An admin of the shop.', provisional: true },
  'settings-notifications': { what: 'What the system tells you and how.', who: 'Anyone with an account.', provisional: true },
  'settings-integrations': { what: 'The connections to DocketManager and QuickBooks and what each has sent.', who: 'An admin of the shop.', provisional: true },
  'settings-stripe': { what: 'How the shop takes payment through its portals.', who: 'An admin of the shop.', provisional: true },
  portals: { what: "Your customers' branded ordering sites; their orders land on the same floor.", who: 'An admin of the shop and the portal admins.', provisional: true },
  // One shell 5 of 5: the two Settings tabs the one shell added; provisional until the Guide names them.
  'settings-portals': { what: "Your customers' branded ordering sites; their orders land on the same floor.", who: 'An admin of the shop and the portal admins.', provisional: true },
  'settings-hotel-orders': { what: 'Every order a hotel placed through its portal, searchable; each opens on the floor order page.', who: 'Any staff role.', provisional: true },
};

/** The pages whose sentence is the Guide's, verbatim (ruling 30 Nov 2026 night). */
export const GUIDE_PAGES: PageKey[] = (Object.keys(PAGE_SENTENCES) as PageKey[]).filter((key) => !PAGE_SENTENCES[key].provisional);

/** The settings tab a path belongs to, or null off the settings pages. */
export function settingsPageKey(pathname: string): PageKey | null {
  // The settings live at /production/settings/<tab> (one shell); the old hub's /settings/<tab> redirects there.
  const tab = pathname.replace(/^\/production\/settings\/?/, '').replace(/^\/settings\/?/, '').split('/')[0];
  const key = `settings-${tab}` as PageKey;
  return tab && key in PAGE_SENTENCES ? key : null;
}

export function pageSentence(key: PageKey): string {
  const words = PAGE_SENTENCES[key];
  return words.who ? `${words.what} ${words.who}` : words.what;
}
