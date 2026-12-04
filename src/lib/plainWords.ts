/** Plain words, by rule (rev 49 dispatch, 30 Nov 2026, item 2).
 *
 * A screen never shows a person the system's own words for things. Each
 * entry names the forbidden text, the words that replace it, and why. The
 * sweep test (`src/__tests__/PlainWordsSweep.test.tsx`) renders every floor
 * and settings page and fails on any forbidden text in the rendered DOM;
 * `forbiddenWordsIn` is the check. A rule's own replacement never trips it
 * ("used by a batch" is not "used"), and a rule may be case-sensitive when
 * the forbidden form is a label ("Used") and the lowercase word is ordinary
 * prose. */

export interface PlainWordRule {
  /** The forbidden text, as a person would see it. */
  forbidden: string;
  /** What a screen says instead. */
  replacement: string;
  /** Why the forbidden text is not a shop's word. */
  reason: string;
  /** Match the forbidden text only in this exact case (a label form). */
  caseSensitive?: boolean;
}

export const PLAIN_WORD_RULES: readonly PlainWordRule[] = [
  { forbidden: 'entity', replacement: 'bills to', reason: 'the shop asks who is billed, not which legal entity a unit belongs to' },
  { forbidden: 'entities', replacement: 'bills to', reason: 'plural of the above' },
  { forbidden: 'scan code', replacement: 'ticket code', reason: 'it is the code printed on the batch ticket; the scanner is how it is read, not what it is' },
  { forbidden: 'slots', replacement: 'positions', reason: 'a sheet has positions; "slots" is the planner\'s word' },
  { forbidden: 'slot', replacement: 'position', reason: 'singular of the above' },
  { forbidden: 'blanks', replacement: 'empty positions', reason: 'an unfilled position on the sheet is empty; "blank" reads as blank stock' },
  { forbidden: 'blank', replacement: 'empty', reason: 'singular of the above' },
  { forbidden: 'evidence agrees?', replacement: 'confirmed by later evidence', reason: 'a question mark is not a column; say what the column answers' },
  { forbidden: 'Used', replacement: 'Used by a batch', reason: 'the Products header: used by what', caseSensitive: true },
  { forbidden: 'station view', replacement: 'This screen is for the device at a station.', reason: 'the station page opens with what it is for, not what it is called' },
  { forbidden: 'no station yet', replacement: 'Choose the station and your initials once', reason: 'say what to do, not what is missing' },
  { forbidden: 'scanner or phone', replacement: 'then scan each batch ticket when it arrives and when it leaves', reason: 'say what the device does' },
  { forbidden: 'hotel_portal', replacement: 'hotel portal', reason: 'a channel code is the system\'s name for the channel' },
  { forbidden: 'press_run', replacement: 'press run', reason: 'a channel code is the system\'s name for the channel' },
  { forbidden: 'stocked_goods', replacement: 'stocked goods', reason: 'a channel code is the system\'s name for the channel' },  { forbidden: 'person_hold', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'awaiting_proof', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'art_missing', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'art_ambiguous', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'art_preflight', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'stock_unknown', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'stock_mixed', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'exceeds_capacity', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'lead_time_band_missing', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'batch_pending', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'class_unknown', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'needs_price', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'ship_to_incomplete', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'ship_to_unparsed', replacement: 'the hold in words', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'release_unit_held_from_station', replacement: 'Batch held', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
  { forbidden: 'release_unit_hold_cleared', replacement: 'Hold released', reason: 'a hold code is the system\'s name for why (floor walk 4 Dec 2026, F2)' },
];

export interface ForbiddenWordFinding {
  rule: PlainWordRule;
  /** The matched text as it appeared. */
  found: string;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The forbidden words present in rendered text, each with its rule. A
 * rule's own replacement is removed from the text before the rule is tried,
 * so "used by a batch" never reads as "used", and every match is word-bounded
 * so "position" never reads inside "positions". */
export function forbiddenWordsIn(text: string): ForbiddenWordFinding[] {
  const findings: ForbiddenWordFinding[] = [];
  for (const rule of PLAIN_WORD_RULES) {
    const flags = rule.caseSensitive ? 'g' : 'gi';
    const withoutReplacement = text.replace(new RegExp(escape(rule.replacement), flags), ' ');
    const pattern = new RegExp(`(?<![\\w])${escape(rule.forbidden)}(?![\\w])`, flags);
    const match = withoutReplacement.match(pattern);
    if (match) findings.push({ rule, found: match[0] });
  }
  return findings;
}

/** The words a screen uses for a channel, intake or release, from its code. */
export function channelWords(code: string | null | undefined): string {
  switch ((code ?? '').trim()) {
    case '':
      return 'every channel';
    case 'taylor':
      return 'Taylor';
    case 'inspire':
      return 'Inspire';
    case 'pagedna':
      return 'PageDNA';
    case 'email':
      return 'Email';
    case 'portal':
    case 'hotel_portal':
      return 'hotel portal';
    case 'press_run':
      return 'press run';
    case 'stocked_goods':
      return 'stocked goods';
    default:
      return (code as string).replace(/_/g, ' ');
  }
}

/** The words for where a product's stock answer came from (the Products page). */
export const SPEC_SOURCE_WORDS: Record<string, string> = {
  all: 'all',
  person: 'a person',
  import: 'the product table',
  history: 'the batches that ran',
  docket: 'a Docket item',
};

export function specSourceWords(source: string): string {
  return SPEC_SOURCE_WORDS[source] ?? source;
}
