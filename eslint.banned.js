// alert() is banned (30 Oct 2026, ruling R1). Outcomes go through the status
// region: useAction(label, fn) for a mutation, useStatus().announce for
// anything else. This object is shared by eslint.config.js (the full lint) and
// eslint.banned.config.js (the CI gate, which runs only these rules so that
// pre-existing lint debt cannot mask a returning alert()).
const message =
  'alert() is banned: report the outcome through the status region (useAction / useStatus), not a modal.';

export const bannedCallRules = {
  'no-restricted-globals': ['error', { name: 'alert', message }],
  'no-restricted-properties': [
    'error',
    { object: 'window', property: 'alert', message },
    { object: 'globalThis', property: 'alert', message },
  ],
};

// Shop-local dates (Clayton's Deploy 5 walk, 8 Dec 2026; ratchet 9 Dec 2026):
// a date or time said with toLocaleDateString / toLocaleTimeString /
// toLocaleString and no explicit timeZone is the browser's zone, not the
// shop's. Say a stored instant through src/lib/shopTime.ts. A ratchet: a
// warning everywhere, capped by --max-warnings at today's count in
// package.json (lint:banned), and an error in the batch and hold helpers,
// which carry none. The selector is coarse on purpose: a number's
// toLocaleString counts too, and a reviewer reads each new one.
export const LOCALE_WITHOUT_ZONE =
  "CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]:not(:has(Property[key.name='timeZone']))";
const localeMessage =
  'A date or time said without timeZone is the browser\'s zone: use src/lib/shopTime.ts (the shop\'s zone).';
export const localeWithoutZone = { selector: LOCALE_WITHOUT_ZONE, message: localeMessage };
export const localeRatchetRules = {
  'no-restricted-syntax': ['warn', localeWithoutZone],
};
export const localeZeroRules = {
  'no-restricted-syntax': ['error', localeWithoutZone],
};
// The batch and hold helpers: none today, and none may come back.
export const LOCALE_ZERO_FILES = [
  'src/lib/shopTime.ts',
  'src/lib/holds.ts',
  'src/lib/recordedNotSent.ts',
  'src/lib/production.ts',
  'src/lib/releaseUnitCopy.ts',
  'src/components/production/NoteButton.tsx',
  'src/components/production/HeldNotice.tsx',
  'src/components/orders/OrderHeader.tsx',
  'src/pages/production/BatchPage.tsx',
  'src/pages/production/BatchesPage.tsx',
];
