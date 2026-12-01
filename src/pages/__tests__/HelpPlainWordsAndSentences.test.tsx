import { describe, expect, it } from 'vitest';
import { forbiddenWordsIn } from '../../lib/plainWords';
import { PAGE_SENTENCES, GUIDE_PAGES, type PageKey } from '../../lib/pageSentences';
import floor from '../../content/help/floor.md?raw';
import admin from '../../content/help/admin.md?raw';
import hotelBuyer from '../../content/help/hotel-buyer.md?raw';
import rgiAdmin from '../../content/help/rgi-admin.md?raw';
import whereIs from '../../content/help/where-is.md?raw';

/** Overnight dispatch (30 Nov → 1 Dec 2026), item 5: the manual says things in
 * the plain words of the screens (fe #150) and each page's description opens
 * with that page's sentence (fe #154), so the manual and the screen say the
 * same thing. */

const pages: Record<string, string> = { floor, admin, 'hotel-buyer': hotelBuyer, 'rgi-admin': rgiAdmin, 'where-is': whereIs };

/** The screens each manual page describes, by the sentence module's key. */
const sentencesOn: Record<string, PageKey[]> = {
  floor: ['batches', 'batch', 'push-out', 'proposals', 'held', 'floor', 'stocked-goods', 'orders', 'products', 'whereabouts', 'settings-floor'],
  admin: ['settings-portals', 'settings-hotel-orders', 'settings-company', 'settings-team', 'settings-admin', 'settings-audit-trail', 'settings-notifications', 'settings-integrations', 'settings-stripe', 'settings-floor'],
  'rgi-admin': ['settings-portals', 'settings-team', 'settings-admin', 'settings-hotel-orders'],
  'where-is': GUIDE_PAGES,
};

describe('the manual, in plain words', () => {
  for (const [slug, source] of Object.entries(pages)) {
    it(`${slug}.md carries no forbidden word`, () => {
      const findings = forbiddenWordsIn(source).map((f) => `${f.rule.forbidden} → ${f.rule.replacement} (found "${f.found}")`);
      expect(findings, findings.join('; ')).toEqual([]);
    });
  }
});

describe("the manual quotes each screen's sentence", () => {
  for (const [slug, keys] of Object.entries(sentencesOn)) {
    it(`${slug}.md names every screen it describes by its sentence`, () => {
      const source = pages[slug]!;
      for (const key of keys) {
        expect(source, `${slug}: ${key}`).toContain(PAGE_SENTENCES[key].what);
      }
    });
  }

  it('the Where is… table lists every Guide sentence once each', () => {
    for (const key of GUIDE_PAGES) {
      const what = PAGE_SENTENCES[key].what;
      expect(whereIs.split(what).length - 1, key).toBe(1);
    }
  });
});
