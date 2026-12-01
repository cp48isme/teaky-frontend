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
  // One shell 2 of 5: the customers' portals and the hotel orders are Settings pages of the shop, not a second shell.
  { slug: 'portals', label: 'Portals' },
  { slug: 'hotel-orders', label: 'Hotel orders' },
];

export const PORTALS_ROOT = `${SETTINGS_ROOT}/portals`;
export const HOTEL_ORDERS_ROOT = `${SETTINGS_ROOT}/hotel-orders`;

export function portalPath(portalId: string): string {
  return `${PORTALS_ROOT}/${portalId}`;
}
export function portalProductsPath(portalId: string): string {
  return `${PORTALS_ROOT}/${portalId}/products`;
}
/** A hotel order opens on the floor's order page (fe #153), with the list as the way back. */
export function hotelOrderPath(orderId: string): string {
  return `/production/orders/${orderId}?from=${encodeURIComponent(HOTEL_ORDERS_ROOT)}`;
}

/** Where the old `/portals/<rest>` and `/orders/<rest>` addresses go now (bookmarks, the manual, notifications). */
export function redirectedLegacyPath(pathname: string, search = '', hash = ''): string | null {
  const portals = pathname.match(/^\/portals(?:\/(.*))?$/);
  if (portals) return `${PORTALS_ROOT}${portals[1] ? `/${portals[1]}` : ''}${search}${hash}`;
  const orders = pathname.match(/^\/orders(?:\/(.*))?$/);
  if (orders) {
    const rest = orders[1] ?? '';
    if (rest === '' || rest === 'new' || rest === 'entry') return `${HOTEL_ORDERS_ROOT}${rest ? `/${rest}` : ''}${search}${hash}`;
    return `/production/orders/${rest}${search}${hash}`;
  }
  return null;
}


export function settingsPath(slug: string): string {
  return `${SETTINGS_ROOT}/${slug}`;
}

/** Where an old `/settings/<rest>` address goes now. */
export function redirectedSettingsPath(pathname: string, search = '', hash = ''): string {
  const rest = pathname.replace(/^\/settings\/?/, '');
  return `${SETTINGS_ROOT}${rest ? `/${rest}` : ''}${search}${hash}`;
}
