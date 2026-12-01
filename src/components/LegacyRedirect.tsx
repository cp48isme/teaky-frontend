import { Navigate, useLocation } from 'react-router-dom';
import { redirectedLegacyPath } from '../lib/settingsPaths';
import NotFoundPage from '../pages/NotFoundPage';

/** `/portals/*` and `/orders/*` → their places in the one shell (rev 49 item 1, 2 of 5):
 * the customers' portals under Settings, the hotel-order list under Settings, an order on the
 * floor's order page. Query and hash kept. */
export default function LegacyRedirect() {
  const { pathname, search, hash } = useLocation();
  const to = redirectedLegacyPath(pathname, search, hash);
  return to ? <Navigate to={to} replace /> : <NotFoundPage />;
}
