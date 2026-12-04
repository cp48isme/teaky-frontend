import { resetCurrentUser } from './currentUser';
import { resetMyOrganization } from '../hooks/useMyOrganization';
import { resetProductionShell } from '../hooks/useProductionShell';

/** Forget everything cached for the session that is ending (walk 4 Dec 2026,
 * F11): the next sign-in, in the same tab, reads its own shop's name and
 * organisation, never the last person's. The caches are also keyed by the
 * session, so a missed reset still cannot show a stale shop. */
export function forgetSessionCaches(): void {
  resetCurrentUser();
  resetMyOrganization();
  resetProductionShell();
}
