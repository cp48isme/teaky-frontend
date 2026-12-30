import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { openJobTicket } from '../../api/production';
import { colors } from './ProductionLayout';
import ActionResult from './ActionResult';
import AuthedDownloadLink from '../ui/AuthedDownloadLink';
import type { BatchPage as BatchPageFacts, BatchPageFile, BatchPageLine } from '../../types/batchPage';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';
import { shopLocale } from '../../lib/shopTime';

/** "What goes with it" — the job ticket with its button, the imposed sheet,
 * the art count with its link — read from the batch page
 * (`GET /release-units/{id}/page`). One block, shown on the batch page and
 * on push-out beside the preview (fe #129, word 28 Nov 2026), so the two
 * never disagree about what a batch carries. Never a sentence about absence
 * with no action: a missing ticket offers to generate it. */

export function artText(withArt: number, lines: number): string {
  if (lines === 0) return 'No lines in this batch yet.';
  const verb = withArt === 1 || lines === 1 ? 'has' : 'have';
  const noun = `line${lines === 1 ? '' : 's'}`;
  return withArt === lines ? `${withArt} of ${lines} ${noun} ${verb} art` : `${withArt} of ${lines} ${noun} ${verb} art — ${lines - withArt} without; art comes with the line from its channel, or is held on All Channel Orders`;
}

export default function GoesWithIt({ unitId, facts, readOnly = false, onChanged, heading = true, artLines = false }: { unitId: string; facts: BatchPageFacts | null; readOnly?: boolean; onChanged?: () => Promise<void> | void; heading?: boolean; artLines?: boolean }) {
  const [ticketBusy, setTicketBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  async function showTicket() {
    setTicketBusy(true);
    setRefusal(null);
    try {
      await openJobTicket(unitId);
      if (onChanged) await onChanged();
    } catch (e: unknown) {
      setRefusal(e instanceof Error ? e.message : 'The job ticket could not be opened. Try again; if it keeps failing, tell Teaky support.');
    } finally {
      setTicketBusy(false);
    }
  }

  return (
    <section style={card} aria-labelledby="with-heading" data-testid="goes-with-it">
      {heading ? <h2 id="with-heading" style={h2}>What goes with it</h2> : <div id="with-heading" style={{ fontWeight: 500 }}>What goes with it</div>}
      {facts ? (
        <div style={{ display: 'grid', gap: 10, fontSize: 14 }}>
          <Row label="Job ticket">
            {facts.job_ticket ? (
              <>
                <FileText file={facts.job_ticket} />
                {readOnly ? null : (
                  <button type="button" onClick={showTicket} disabled={ticketBusy} style={btnSmall} data-testid="open-ticket">
                    Open the ticket (PDF, new tab)
                  </button>
                )}
              </>
            ) : readOnly ? (
              <span>Not generated yet.</span>
            ) : (
              <>
                <span>Not generated yet:</span>
                <button type="button" onClick={showTicket} disabled={ticketBusy} style={btnSmall} data-testid="open-ticket">
                  Generate and open the ticket (PDF, new tab)
                </button>
              </>
            )}
          </Row>
          <Row label="Imposed sheet">{facts.sheet ? <FileText file={facts.sheet} /> : <span>Not imposed yet.</span>}</Row>
          <Row label="Art">
            {/* Rev 48 walk (30 Nov 2026), item 3: the sentence itself links to the held
                list filtered to this batch — the lines without art are held there. */}
            {facts.lines_with_art < facts.lines.length ? (
              <Link to={`/production/held?batch=${encodeURIComponent(unitId)}`} style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: 3 }} title="Open Held, filtered to the lines of this batch" data-testid="art-summary-link">
                <span data-testid="art-summary">{artText(facts.lines_with_art, facts.lines.length)}</span>
              </Link>
            ) : (
              <span data-testid="art-summary">{artText(facts.lines_with_art, facts.lines.length)}</span>
            )}
            {facts.lines_with_art < facts.lines.length ? (
              <Link to="/production/orders" style={{ color: colors.stem }}>
                Open All Channel Orders →
              </Link>
            ) : null}
          </Row>
          {artLines && facts.lines.length ? <ArtLines lines={facts.lines} /> : null}
        </div>
      ) : (
        <div style={{ color: 'var(--sg-muted)', fontSize: 14 }}>Reading the batch…</div>
      )}
      {refusal ? <ActionResult kind="refused" testId="ticket-refusal" compact>Refused: {refusal}</ActionResult> : null}
    </section>
  );
}

/** Bead 70ge (Clayton, 15 Dec 2026): push-out's art count opens into each
 * line with the file it prints from and a link to view it — the batch page's
 * own read, so the same caller sees the same files. */
function ArtLines({ lines }: { lines: BatchPageLine[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 122 }}>
      <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)} style={{ ...btnSmall, alignSelf: 'flex-start' }} data-testid="art-lines-toggle">
        {open ? 'Hide each line’s file' : `Show each line’s file (${lines.length})`}
      </button>
      {open ? (
        <ul id={listId} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }} data-testid="art-lines">
          {lines.map((line) => (
            <li key={line.line_item_id} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'baseline' }} data-testid="art-line">
              <span style={mono}>{line.order_ref}</span>
              <span style={{ color: 'var(--sg-muted)' }}>{line.product}</span>
              <span>·</span>
              <ArtLineFile line={line} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ArtLineFile({ line }: { line: BatchPageLine }) {
  if (line.art_filename && line.art_url) {
    return (
      <>
        <span style={mono} data-testid="art-line-file">{line.art_filename}</span>
        <AuthedDownloadLink href={line.art_url} filename={line.art_filename} style={{ color: colors.stem }} data-testid="art-line-view" aria-label={`View ${line.art_filename} (${line.order_ref}, new tab)`}>
          View
        </AuthedDownloadLink>
      </>
    );
  }
  if (line.art_files) {
    // An older backend counts the file but does not name it.
    return <span data-testid="art-line-file">has art; its name is on the order's files</span>;
  }
  return (
    <span style={{ color: 'var(--sg-danger)' }} data-testid="art-line-file">
      no art
    </span>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
      <span style={{ ...lbl, width: 110 }}>{label}</span>
      {children}
    </div>
  );
}

function FileText({ file }: { file: BatchPageFile }) {
  const shopTimezone = useShopTimezone();
  const generated = shopLocale(file.generated_at, shopTimezone, 'dateTime', 'en-US');
  return (
    <span>
      <span style={mono}>{file.filename}</span> <span style={{ color: 'var(--sg-muted)' }}>· {(file.size_bytes / 1024).toFixed(1)} KB{generated ? ` · ${generated}` : ''}</span>
    </span>
  );
}

const card: React.CSSProperties = { background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 };
const h2: React.CSSProperties = { margin: 0, fontSize: 17, fontWeight: 600 };
const lbl: React.CSSProperties = { fontSize: 12, color: 'var(--sg-muted)', textTransform: 'uppercase', letterSpacing: '.02em', display: 'block' };
const mono: React.CSSProperties = { fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 };
const btn: React.CSSProperties = { padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)', fontWeight: 500, minHeight: 44, font: 'inherit', cursor: 'pointer' };
const btnSmall: React.CSSProperties = { ...btn, minHeight: 36, padding: '6px 12px', fontSize: 13 };
