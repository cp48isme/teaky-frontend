import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { getMailReview, listMailReviews } from '../../api/mailReview';
import ActionResult from '../../components/production/ActionResult';
import ProductionLayout from '../../components/production/ProductionLayout';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';
import {
  EMPTY_SENTENCE,
  NOT_AN_ORDER_NOTICE,
  deletionWords,
  detailErrorSentence,
  loadErrorSentence,
  reasonSentence,
  sizeWords,
  whenSaid,
  withheldSentence,
} from '../../lib/mailReviewCopy';
import { hasIntakePull } from '../../lib/roles';
import type { MailReviewCopy, MailReviewItem } from '../../types/mailReview';

/** The mail review list (C3, Guardian 28 Dec 2026): mail the PageDNA intake
 * did not take, kept as a review copy for 7 days and shown nowhere else. It
 * is read only: there is no way here to turn mail into an order (the backend
 * has no route for it) and no delete (the bucket's lifecycle deletes it).
 * The body is plain text, never HTML. For holders of intake:pull. */

export const MAIL_REVIEW_PATH = '/production/mail-review';

/** Only the status is kept: the server's detail and the browser's error
 * never reach the page (Guardian 18:15 B1). */
function errorStatus(e: unknown): number | null {
  return e instanceof ApiError ? e.status : null;
}

const muted = { color: 'var(--sg-muted)', fontSize: 14 } as const;
const card = { background: 'var(--sg-card, #fff)', border: '1px solid var(--sg-line, #e7e2da)', borderRadius: 8, padding: 16 } as const;

export default function MailReviewPage({ allowed = hasIntakePull(), now = new Date() }: { allowed?: boolean; now?: Date } = {}) {
  const { name } = useParams<{ name?: string }>();
  return (
    <ProductionLayout>
      {/* display: contents keeps the layout as it was; the wrapper only marks
          the page's own content apart from the shell around it. */}
      <div data-testid="mail-review-content" style={{ display: 'contents' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>Mail review</h1>
      </div>
      {!allowed ? (
        <div role="status" data-testid="mail-review-refused" style={{ fontSize: 15 }}>
          You don't have the intake role on this shop, so the mail review list is not yours to read. Ask the shop's admin if you need it.
        </div>
      ) : (
        <>
          <div role="note" data-testid="mail-review-notice" style={{ ...card, background: 'var(--sg-warn-bg, #fff7e6)', fontSize: 15, lineHeight: 1.5 }}>
            {NOT_AN_ORDER_NOTICE}
          </div>
          {name ? <MailReviewDetail name={name} now={now} /> : <MailReviewList now={now} />}
        </>
      )}
      </div>
    </ProductionLayout>
  );
}

function MailReviewList({ now }: { now: Date }) {
  const tz = useShopTimezone();
  const [items, setItems] = useState<MailReviewItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    listMailReviews()
      .then((list) => {
        if (alive) setItems(list);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(loadErrorSentence(errorStatus(e)));
      });
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <ActionResult kind="refused" testId="mail-review-error">{error}</ActionResult>;
  if (items === null) return <div style={muted} data-testid="mail-review-reading">Reading the mail review list…</div>;
  if (items.length === 0) return <div style={{ fontSize: 15 }} data-testid="mail-review-empty">{EMPTY_SENTENCE}</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={muted} data-testid="mail-review-count">
        {items.length} message{items.length === 1 ? '' : 's'} kept for review. Open one to see its attachments' names and its body.
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="mail-review-list">
        {items.map((item) => (
          <li key={item.key} style={card} data-testid="mail-review-item">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'baseline' }}>
              <Link to={`${MAIL_REVIEW_PATH}/${encodeURIComponent(item.key)}`} style={{ fontWeight: 600, fontSize: 16, color: 'var(--sg-ink)' }} data-testid="mail-review-open">
                {item.subject || (item.body_withheld ? '(subject held back)' : '(no subject)')}
              </Link>
              <span style={muted} data-testid="mail-review-deletion">{deletionWords(item.received_at, now)}</span>
            </div>
            <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 12px', margin: '10px 0 0', fontSize: 14 }}>
              <dt style={muted}>Received</dt>
              <dd style={{ margin: 0 }} data-testid="mail-review-received">{whenSaid(item.received_at, tz)}</dd>
              <dt style={muted}>From</dt>
              <dd style={{ margin: 0, overflowWrap: 'anywhere' }} data-testid="mail-review-from">{item.from_header || '(no From address)'}</dd>
              <dt style={muted}>Why it was set aside</dt>
              <dd style={{ margin: 0 }} data-testid="mail-review-reason">{reasonSentence(item.reason, item.reason_text)}</dd>
            </dl>
            {item.body_withheld ? (
              <div style={{ ...muted, marginTop: 8 }} data-testid="mail-review-withheld-flag">Body held back: it looked like it carried payment details.</div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function MailReviewDetail({ name, now }: { name: string; now: Date }) {
  const tz = useShopTimezone();
  const [copy, setCopy] = useState<MailReviewCopy | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setCopy(null);
    setError(null);
    getMailReview(name)
      .then((found) => {
        if (alive) setCopy(found);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(detailErrorSentence(errorStatus(e)));
      });
    return () => {
      alive = false;
    };
  }, [name]);

  const back = (
    <Link to={MAIL_REVIEW_PATH} style={{ fontSize: 14, color: 'var(--sg-ink)' }} data-testid="mail-review-back">
      ← All mail for review
    </Link>
  );
  if (error) return <>{back}<ActionResult kind="refused" testId="mail-review-error">{error}</ActionResult></>;
  if (copy === null) return <>{back}<div style={muted} data-testid="mail-review-reading">Reading this mail…</div></>;

  const withheld = copy.body_text === null || copy.body_text === undefined;
  const attachments = copy.attachments ?? [];
  return (
    <>
      {back}
      <article style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }} data-testid="mail-review-detail">
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }} data-testid="mail-review-subject">
          {copy.subject || (withheld ? '(subject held back)' : '(no subject)')}
        </h2>
        <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 12px', margin: 0, fontSize: 14 }}>
          <dt style={muted}>Received</dt>
          <dd style={{ margin: 0 }} data-testid="mail-review-received">{whenSaid(copy.received_at, tz)}</dd>
          <dt style={muted}>Deleted</dt>
          <dd style={{ margin: 0 }} data-testid="mail-review-deletion">{deletionWords(copy.received_at, now)}</dd>
          <dt style={muted}>From</dt>
          <dd style={{ margin: 0, overflowWrap: 'anywhere' }} data-testid="mail-review-from">{copy.from_header || '(no From address)'}</dd>
          <dt style={muted}>To</dt>
          <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{copy.to_header || '(no To address)'}</dd>
          {copy.date_header ? (
            <>
              <dt style={muted}>Date the sender's mail gave</dt>
              <dd style={{ margin: 0 }} data-testid="mail-review-date-header">{copy.date_header}</dd>
            </>
          ) : null}
          <dt style={muted}>Why it was set aside</dt>
          <dd style={{ margin: 0 }} data-testid="mail-review-reason">{reasonSentence(copy.reason, copy.reason_text)}</dd>
          {copy.sender_check?.why ? (
            <>
              <dt style={muted}>Sender check</dt>
              <dd style={{ margin: 0 }} data-testid="mail-review-sender-check">{copy.sender_check.why}</dd>
            </>
          ) : null}
        </dl>
        <section>
          <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 600 }}>Attachments</h3>
          {attachments.length === 0 ? (
            <div style={muted} data-testid="mail-review-no-attachments">None.</div>
          ) : (
            <>
              <div style={{ ...muted, marginBottom: 4 }}>Named only: the files themselves were not kept.</div>
              <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14 }} data-testid="mail-review-attachments">
                {attachments.map((a, i) => (
                  <li key={`${a.name}-${i}`} style={{ overflowWrap: 'anywhere' }}>
                    {a.name || '(no name)'} <span style={muted}>({a.content_type}, {sizeWords(a.size_bytes)})</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section>
          <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 600 }}>Body</h3>
          {withheld ? (
            <div role="status" data-testid="mail-review-body-withheld" style={{ fontSize: 15 }}>
              {withheldSentence(copy.body_withheld_because ?? [])}
            </div>
          ) : copy.body_text ? (
            <>
              <div style={{ ...muted, marginBottom: 4 }}>As plain text, with card-like details scrubbed, and cut at 20 KB.</div>
              {/* Text, never HTML: React escapes it, so markup in a mail shows as its characters. */}
              <pre data-testid="mail-review-body" style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13, lineHeight: 1.5, background: 'var(--sg-page)', border: '1px solid var(--sg-line, #e7e2da)', borderRadius: 6, padding: 12, maxHeight: 480, overflow: 'auto' }}>
                {copy.body_text}
              </pre>
            </>
          ) : (
            <div style={muted} data-testid="mail-review-body-empty">This mail had no text body.</div>
          )}
        </section>
      </article>
    </>
  );
}
