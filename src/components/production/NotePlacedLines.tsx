import type { NotePlacedLine } from '../../types/production';

/** W12 (Clayton, 7 Dec 2026; Fable on #426 and #430): a line placed on a batch
 * because a person cleared its art or ship-to hold with a note says so where
 * the floor reads it — the batch page, the station card, push-out's confirm.
 * The sentence is the server's, verbatim. Renders nothing when the backend
 * sends none (or predates #430). */
export default function NotePlacedLines({
  rows,
  tone = 'light',
}: {
  rows?: NotePlacedLine[] | null;
  tone?: 'light' | 'dark';
}) {
  if (!rows?.length) return null;
  return (
    <ul
      data-testid="note-placed"
      role="note"
      style={{
        listStyle: 'none',
        margin: 0,
        padding: '0 0 0 10px',
        borderLeft: '3px solid var(--sg-warn)',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        fontSize: 14,
        color: tone === 'dark' ? 'var(--sg-paper)' : 'inherit',
      }}
    >
      {rows.map((row) => (
        <li key={`${row.line_item_id}-${row.reason}`} data-testid="note-placed-row" data-no-art={row.no_art_file ? 'true' : 'false'}>
          {row.sentence}
        </li>
      ))}
    </ul>
  );
}
