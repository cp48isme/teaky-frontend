import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '../AppLayout';
import ProductionLayout from '../../production/ProductionLayout';
import { clearSession, setSession } from '../../../api/client';
import { resetCurrentUser } from '../../../lib/currentUser';

/** One shell, 3 of 5 (rev 49 item 1): the links fe #131 put between the two
 * shells come out — there is one shell for a shop. The "?" and the account
 * menu stay in both headers; the shop's mark stays the way home. */

vi.mock('../../../hooks/useMyOrganization', () => ({ useMyOrganization: () => ({ organization: { id: 'o', name: 'Shop', is_managed: true } }) }));
vi.mock('../../../hooks/useSelfServeOnboarding', () => ({ useSelfServeOnboarding: () => ({ selfServe: false }) }));
vi.mock('../../../hooks/useNotifications', () => ({ useNotifications: () => ({ unreadCount: 0, refresh: vi.fn(), notifications: [] }) }));
vi.mock('../../../hooks/useLoginLimiterStatus', () => ({ useLoginLimiterStatus: () => null }));
vi.mock('../../../hooks/useProductionShell', () => ({ useProductionShell: () => ({ name: 'Shot Shop', mark: { source: 'teaky', url: '', alt: 'Teaky' } }) }));
vi.mock('../../../api/auth', () => ({ getMe: vi.fn(() => Promise.resolve({ id: 'user-1', email: 'x@example.com', display_name: null, organization_id: 'o', roles: ['printer_admin'], home: '/production/batches', has_floor: true })), logout: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));

function tokenWith(roles: string[], sub = 'user-1'): string {
  const b64 = (s: string) => btoa(s).replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ sub, roles }))}.sig`;
}

describe('one shell: no links between shells', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCurrentUser();
    setSession({ access_token: tokenWith(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  });
  afterEach(() => clearSession());

  it('the dashboard shell has no "Production floor →"; the "?" stays', () => {
    render(<MemoryRouter><AppLayout><div>body</div></AppLayout></MemoryRouter>);
    expect(screen.queryByTestId('to-floor-link')).toBeNull();
    expect(screen.queryByText('Production floor →')).toBeNull();
    expect(screen.getByTestId('help-link')).toHaveAttribute('href', '/help');
  });

  it('the floor shell has no "← Shop admin" and no "← Dashboard"; the mark, the "?" and the account menu stay', () => {
    render(<MemoryRouter><ProductionLayout readOnly={false}><div>body</div></ProductionLayout></MemoryRouter>);
    expect(screen.queryByTestId('to-admin-link')).toBeNull();
    expect(screen.queryByTestId('dashboard-link')).toBeNull();
    expect(screen.queryByText('← Dashboard')).toBeNull();
    expect(screen.getByTestId('shell-mark-link')).toBeInTheDocument();
    expect(screen.getByTestId('help-link')).toHaveAttribute('href', '/help');
    expect(screen.getByTestId('account-menu')).toBeInTheDocument();
    const labels = Array.from(screen.getByRole('navigation', { name: 'Production' }).querySelectorAll('a')).map((a) => a.textContent?.trim());
    expect(labels[0]).toBe('All Channel Orders');
  });
});
