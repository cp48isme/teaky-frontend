import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/client';
import { getPressRunConfigFull, seedPressRunConfig, withShippingDefaults } from '../../api/production';
import type { PressRunConfigFull, ShippingDefaults as Defaults } from '../../api/production';
import ActionResult from './ActionResult';
import { colors } from './ProductionLayout';

/** Shipping defaults (rev 48 walk, 30 Nov 2026, item 8): the three values the
 * ALLORDER shipping row cannot be written without — the UPS account, the
 * billing option and the service — set here by a printer admin. Until this
 * block no page set them: the API (`PUT /organizations/me/press-run-config`,
 * permission production:rules) existed and nothing in the app called it to
 * write. The route replaces the whole configuration, so Save sends back the
 * configuration this block read with only these three changed; the answer
 * names what changed and renders beside the button. The stocked-goods
 * refusal links here (`#shipping-defaults`). */

export const SHIPPING_DEFAULTS_ANCHOR = 'shipping-defaults';

const field: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, minWidth: 180 };
const input: React.CSSProperties = { padding: '9px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit', minHeight: 44 };
const btn: React.CSSProperties = { padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: colors.vein, color: '#fff', fontWeight: 500, minHeight: 44, font: 'inherit', cursor: 'pointer' };

const FIELDS: { key: keyof Defaults; label: string; hint: string }[] = [
  { key: 'ups_account', label: 'UPS account', hint: 'UPS_No on the row' },
  { key: 'billing_option', label: 'Billing option', hint: 'e.g. Bill to Third Party' },
  { key: 'service_type', label: 'Service', hint: 'e.g. GND' },
];

export function savedText(changedKeys: string[]): string {
  return changedKeys.includes('shipping_csv')
    ? 'Shipping defaults saved — the next Mark picked writes its row with them.'
    : 'Nothing changed — these were the values already.';
}

export function refusedText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 403) return 'Not allowed — only a printer admin sets the shipping defaults.';
    return `Not saved (${e.status}) — ${e.message}`;
  }
  return `Not saved — ${e instanceof Error ? e.message : 'the save was refused'}. The values on the server are unchanged.`;
}

export default function ShippingDefaults() {
  const [config, setConfig] = useState<PressRunConfigFull | null>(null);
  const [fields, setFields] = useState<Defaults>({ ups_account: '', billing_option: '', service_type: '' });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'done' | 'refused'; text: string } | null>(null);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    getPressRunConfigFull()
      .then((c) => {
        setConfig(c);
        const s = c.shipping_csv ?? {};
        setFields({ ups_account: String(s.ups_account ?? ''), billing_option: String(s.billing_option ?? ''), service_type: String(s.service_type ?? '') });
      })
      .catch((e: unknown) => {
        setLoadError(e instanceof ApiError && e.status === 403 ? 'Only a printer admin can read and set the shipping defaults.' : 'The shipping defaults could not be read.');
      });
  }, []);

  useEffect(() => {
    if (window.location.hash === `#${SHIPPING_DEFAULTS_ANCHOR}`) ref.current?.scrollIntoView?.({ block: 'start' });
  }, [config]);

  async function save() {
    if (!config) return;
    setBusy(true);
    setResult(null);
    try {
      const next = withShippingDefaults(config, fields);
      const answer = await seedPressRunConfig(next, false);
      setConfig(next);
      setResult({ kind: 'done', text: savedText(answer.changed_keys) });
    } catch (e: unknown) {
      setResult({ kind: 'refused', text: refusedText(e) });
    } finally {
      setBusy(false);
    }
  }

  const blank = FIELDS.filter((f) => !fields[f.key].trim()).map((f) => f.label);

  return (
    <section ref={ref} id={SHIPPING_DEFAULTS_ANCHOR} data-testid="shipping-defaults" style={{ background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Shipping defaults</h2>
        <div style={{ fontSize: 13, color: 'var(--sg-muted)', marginTop: 4 }}>
          What every ALLORDER shipping row carries for the shop. Stocked goods cannot be marked picked while any of the three is blank.
        </div>
      </div>
      {loadError ? (
        <div role="alert" style={{ color: 'var(--sg-danger)', fontSize: 14 }} data-testid="shipping-defaults-unavailable">{loadError}</div>
      ) : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {FIELDS.map((f) => (
              <label key={f.key} style={field}>
                {f.label}
                <input value={fields[f.key]} disabled={!config || busy} onChange={(e) => setFields((prev) => ({ ...prev, [f.key]: e.target.value }))} placeholder={f.hint} style={input} data-testid={`shipping-${f.key}`} />
              </label>
            ))}
          </div>
          {result ? <ActionResult kind={result.kind} testId="shipping-defaults-result" compact>{result.text}</ActionResult> : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <button type="button" disabled={!config || busy} onClick={save} style={btn} data-testid="shipping-defaults-save">
              {busy ? 'Saving…' : 'Save shipping defaults'}
            </button>
            {blank.length ? (
              <span style={{ fontSize: 13, color: 'var(--sg-muted)' }} data-testid="shipping-defaults-blank">Blank: {blank.join(', ')} — the row refuses until set.</span>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
