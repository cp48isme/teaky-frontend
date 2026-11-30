/** Every page opens with its sentence (rev 49 dispatch, 30 Nov 2026, item 3):
 * one line under each page title saying what the page is for and who uses
 * it. The lines come from the Teaky Floor Guide's "What it is / Who" lines;
 * until Clayton shares the Guide every sentence here is PROVISIONAL, written
 * from what the record and the code say the page is for, and this module is
 * the one place to replace them. The settings pages have no title of their
 * own (the tab is the title), so their sentence sits under the tab bar. */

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
  | 'portals';

export interface PageSentenceWords {
  /** What the page is for, one sentence. */
  what: string;
  /** Who uses it. */
  who: string;
}

export const PAGE_SENTENCES: Record<PageKey, PageSentenceWords> = {
  orders: { what: 'Every line that has come in from every channel, with where it stands and where it went.', who: 'The person checking that nothing is lost between intake and the floor.' },
  batches: { what: 'The sheets being filled right now, oldest first, with what each one waits on.', who: 'The person deciding what goes to press next.' },
  batch: { what: 'One batch: its lines, its files, what goes with it, and what has been done to it.', who: 'The person taking it to press or answering a question about it.' },
  'push-out': { what: 'The one confirmed decision that sends a batch to DocketManager and records it.', who: 'The person pushing out a batch.' },
  held: { what: 'Orders that cannot be placed yet and what each one waits on — a fact, a person, or a rule.', who: 'The person who can answer what the order is waiting for.' },
  proposals: { what: 'Changes proposed to the floor, each with its reason, waiting for a person to approve or decline.', who: 'The people with the floor role; an admin decides.' },
  'stocked-goods': { what: 'Orders picked from the shelf rather than printed, waiting to be marked picked and shipped.', who: 'The person picking and packing stocked goods.' },
  products: { what: 'What the shop knows about each product: its stock, where that answer came from, and whether the batches agree.', who: 'The person correcting a stock answer.' },
  floor: { what: 'This screen is for the device at a station. Choose the station and your initials once; then scan each batch ticket when it arrives and when it leaves.', who: 'The operator at the station.' },
  whereabouts: { what: 'Where one order went: its units, their scans, the pushes to Docket, and what it still waits on.', who: 'Anyone asked "where is it?"' },
  'settings-company': { what: 'The shop as its customers see it: the name on invoices and emails, the logo, the contact details.', who: 'An admin of the shop.' },
  'settings-team': { what: 'Who works here and what each person can do; invitations in and out.', who: 'An admin of the shop.' },
  'settings-admin': { what: 'The acts on members that need a reason and a decision — deactivate, change a role, remove — and the ledger of them.', who: 'An admin of the shop.' },
  'settings-floor': { what: 'How the floor behaves: how Batches opens, where the bridge writes files, which customers get which tags.', who: 'An admin of the shop.' },
  'settings-notifications': { what: 'What the system tells you and how.', who: 'Anyone with an account.' },
  'settings-integrations': { what: 'The connections to DocketManager and QuickBooks and what each has sent.', who: 'An admin of the shop.' },
  'settings-stripe': { what: 'How the shop takes payment through its portals.', who: 'An admin of the shop.' },
  'settings-audit-trail': { what: 'Every recorded act, newest first, who did it and to what.', who: 'An admin of the shop, or anyone asked what happened.' },
  portals: { what: "Your customers' branded ordering sites; their orders land on the same floor.", who: 'An admin of the shop and the portal admins.' },
};

/** The settings tab a path belongs to, or null off the settings pages. */
export function settingsPageKey(pathname: string): PageKey | null {
  const tab = pathname.replace(/^\/settings\/?/, '').split('/')[0];
  const key = `settings-${tab}` as PageKey;
  return tab && key in PAGE_SENTENCES ? key : null;
}

export function pageSentence(key: PageKey): string {
  const words = PAGE_SENTENCES[key];
  return `${words.what} ${words.who}`;
}
