import { Link } from 'react-router-dom';
import type { CustomerEmailOutcome } from '../../types/portal';

/** Fable on backend #413 (O7, the silence made visible): when an act that
 * would email the customer did not, the staff member who acted is told why,
 * and, when the portal's switch is the reason, the way to turn it on. */
const WHY: Partial<Record<CustomerEmailOutcome, string>> = {
  off_for_portal: 'Not emailed: customer email is off for this portal.',
  no_address: 'Not emailed: this order has no address to send to.',
  send_failed: 'Not emailed: the email could not be sent.',
  channel_order: 'Not emailed: channel orders never email the customer.',
};

export default function NotEmailedNote({
  outcome,
  portalId,
}: {
  outcome: CustomerEmailOutcome | null | undefined;
  portalId: string;
}) {
  const why = outcome ? WHY[outcome] : undefined;
  if (!why) return null;
  return (
    <p className="text-sm text-amber-800" role="status" data-testid="not-emailed">
      {why}
      {outcome === 'off_for_portal' ? (
        <>
          {' '}
          <Link to={`/portals/${portalId}`} className="underline" data-testid="not-emailed-setting">
            Portal setting
          </Link>
        </>
      ) : null}
    </p>
  );
}
