/** One shell (rev 49 item 1, ruling 30 Nov 2026 night): the shop's settings
 * live inside the floor shell as a Settings area. These are the one place the
 * paths are spelled; the old hub's `/settings/*` addresses redirect here so
 * bookmarks and the manual's links keep working. */

export const SETTINGS_ROOT = '/production/settings';

export const SETTINGS_TABS: { slug: string; label: string; adminOnly?: boolean }[] = [
  { slug: 'company', label: 'Company' },
  { slug: 'team', label: 'Team' },
  // The admin surface (t03): printer_admin only — hidden from everyone else.
  { slug: 'admin', label: 'Admin', adminOnly: true },
  // The production settings are a tab here, not a second Settings on the floor.
  { slug: 'floor', label: 'Floor', adminOnly: true },
  { slug: 'notifications', label: 'Notifications' },
  { slug: 'integrations', label: 'Integrations' },
  { slug: 'stripe', label: 'Stripe' },
  { slug: 'audit-trail', label: 'Audit Trail' },
];

export function settingsPath(slug: string): string {
  return `${SETTINGS_ROOT}/${slug}`;
}

/** Where an old `/settings/<rest>` address goes now. */
export function redirectedSettingsPath(pathname: string, search = '', hash = ''): string {
  const rest = pathname.replace(/^\/settings\/?/, '');
  return `${SETTINGS_ROOT}${rest ? `/${rest}` : ''}${search}${hash}`;
}
