import { pageSentence, type PageKey } from '../lib/pageSentences';

/** The one line under a page title saying what the page is for and who uses
 * it (rev 49 dispatch, 30 Nov 2026, item 3) — the same component on every
 * page; the words live in `src/lib/pageSentences.ts`. Inside a title's
 * flex row it takes the full width, so it sits under the title whatever
 * else shares the row. */
export default function PageSentence({ page, className }: { page: PageKey; className?: string }) {
  return (
    <p className={className} data-testid="page-sentence" data-page={page} style={{ margin: 0, flexBasis: '100%', width: '100%', fontSize: 14, lineHeight: 1.45, color: 'var(--sg-muted, #6b7280)' }}>
      <span style={{ display: 'inline-block', maxWidth: 720 }}>{pageSentence(page)}</span>
    </p>
  );
}
