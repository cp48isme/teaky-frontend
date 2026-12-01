import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductionLayout from '../../production/ProductionLayout';
import SettingsLayout from '../../../pages/settings/SettingsLayout';
import SettingsRedirect from '../../SettingsRedirect';
import AccountMenu from '../AccountMenu';
import { clearSession, setSession } from '../../../api/client';
import { resetCurrentUser } from '../../../lib/currentUser';
import { redirectedSettingsPath, SETTINGS_ROOT } from '../../../lib/settingsPaths';
import { settingsPageKey } from '../../../lib/pageSentences';

/** One shell (rev 49 item 1, ruling 30 Nov 2026 night): the shop's Settings
 * are an area inside the floor shell — same sidebar, same header — and the
 * old hub's addresses redirect there. */

vi.mock('../../../hooks/useProductionShell', () => ({ useProductionShell: () => ({ name: 'Shot Shop', mark: { source: 'teaky', url: '', alt: 'Teaky' } }) }));
vi.mock('../../../api/auth', () => ({ getMe: vi.fn(() => Promise.resolve({ id: 'user-1', email: 'x@example.com', display_name: null, organization_id: 'o', roles: ['printer_admin'], home: '/production/batches', has_floor: true })), logout: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));

function tokenWith(roles: string[], sub = 'user-1'): string {
  const b64 = (s: string) => btoa(s).replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ sub, roles }))}.sig`;
}

function Shell() {
  return (
    <Routes>
      <Route
        path="/production/settings"
        element={
          <ProductionLayout readOnly={false}>
            <SettingsLayout />
          </ProductionLayout>
        }
      >
        <Route path="team" element={<div data-testid="tab-body">team body</div>} />
        <Route path="company" element={<div data-testid="tab-body">company body</div>} />
      </Route>
      <Route path="/settings/*" element={<SettingsRedirect />} />
      <Route path="/settings" element={<SettingsRedirect />} />
    </Routes>
  );
}

describe('one shell: the Settings area inside the floor shell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCurrentUser();
    setSession({ access_token: tokenWith(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  });
  afterEach(() => clearSession());

  it('renders the tabs under the floor header and sidebar, with the page sentence under the tab bar', async () => {
    render(<MemoryRouter initialEntries={['/production/settings/team']}><Shell /></MemoryRouter>);
    expect(screen.getByRole('navigation', { name: 'Production' })).toBeInTheDocument();
    expect(screen.getByTestId('settings-area')).toBeInTheDocument();
    const tabs = Array.from(screen.getByRole('navigation', { name: 'Settings' }).querySelectorAll('a')).map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(tabs).toEqual([
      ['Company', '/production/settings/company'],
      ['Team', '/production/settings/team'],
      ['Admin', '/production/settings/admin'],
      ['Floor', '/production/settings/floor'],
      ['Notifications', '/production/settings/notifications'],
      ['Integrations', '/production/settings/integrations'],
      ['Stripe', '/production/settings/stripe'],
      ['Audit Trail', '/production/settings/audit-trail'],
      ['Portals', '/production/settings/portals'],
      ['Hotel orders', '/production/settings/hotel-orders'],
    ]);
    expect(screen.getByTestId('page-sentence')).toHaveAttribute('data-page', 'settings-team');
    expect(screen.getByTestId('tab-body')).toHaveTextContent('team body');
  });

  it('the floor sidebar offers Settings after Floor, for staff', () => {
    render(<MemoryRouter initialEntries={['/production/settings/team']}><Shell /></MemoryRouter>);
    const nav = screen.getByRole('navigation', { name: 'Production' });
    const labels = Array.from(nav.querySelectorAll('a')).map((a) => a.textContent?.trim());
    expect(labels.indexOf('Settings')).toBe(labels.indexOf('Floor') + 1);
    expect(nav.querySelector(`a[href="${SETTINGS_ROOT}"]`)).not.toBeNull();
  });

  it('a read-only reader gets no Settings item', () => {
    render(
      <MemoryRouter>
        <ProductionLayout readOnly>
          <div />
        </ProductionLayout>
      </MemoryRouter>,
    );
    const labels = Array.from(screen.getByRole('navigation', { name: 'Production' }).querySelectorAll('a')).map((a) => a.textContent?.trim());
    expect(labels).not.toContain('Settings');
  });

  it("the old hub's addresses redirect into the area, tab and query kept", async () => {
    render(<MemoryRouter initialEntries={['/settings/company?x=1']}><Shell /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('tab-body')).toHaveTextContent('company body'));
    expect(redirectedSettingsPath('/settings')).toBe('/production/settings');
    expect(redirectedSettingsPath('/settings/admin', '?a=1', '#h')).toBe('/production/settings/admin?a=1#h');
  });

  it('the settings sentence is found from either address', () => {
    expect(settingsPageKey('/production/settings/admin')).toBe('settings-admin');
    expect(settingsPageKey('/settings/admin')).toBe('settings-admin');
    expect(settingsPageKey('/production/batches')).toBeNull();
  });

  it('the avatar menu points at the area', async () => {
    render(<MemoryRouter><AccountMenu /></MemoryRouter>);
    screen.getByTestId('account-avatar').click();
    expect(await screen.findByRole('menuitem', { name: 'Settings' })).toHaveAttribute('href', SETTINGS_ROOT);
  });
});
