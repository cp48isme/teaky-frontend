import { Navigate, useLocation } from 'react-router-dom';
import { redirectedSettingsPath } from '../lib/settingsPaths';

/** `/settings/<tab>` → `/production/settings/<tab>` (one shell, rev 49 item 1): the old hub's
 * addresses keep working for bookmarks and the manual's links. */
export default function SettingsRedirect() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={redirectedSettingsPath(pathname, search, hash)} replace />;
}
