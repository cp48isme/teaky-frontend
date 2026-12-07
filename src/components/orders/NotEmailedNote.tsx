import { Link } from 'react-router-dom';
import type { CustomerEmailOutcome } from '../../types/portal';

/** Fable on backend #413 (O7, the silence made visible): when an act that
 * would email the customer did not, because the portal's customer email is
 * off, the staff member who acted is told, with the way to turn it on. */
export default function NotEmailedNote({
  outcome,
  portalId,
}: {
  outcome: CustomerEmailOutcome | null | undefined;
  portalId: string;
}) {
  if (outcome !== 'off_for_portal') return null;
  return (
    <p className="text-sm text-amber-800" role="status" data-testid="not-emailed">
      Not emailed: customer email is off for this portal.{' '}
      <Link to={`/portals/${portalId}`} className="underline" data-testid="not-emailed-setting">
        Portal setting
      </Link>
    </p>
  );
}
