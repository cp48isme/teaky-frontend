import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductionLayout from '../components/production/ProductionLayout';
import TeamPage from '../pages/settings/TeamPage';
import FloorPage from '../pages/production/FloorPage';
import { OrderStatusActions } from '../components/orders/OrderHeader';
import { anOrder } from '../components/orders/__tests__/orderFixture';
import { clearSession, setSession } from '../api/client';
import { resetProductionShell } from '../hooks/useProductionShell';
import { isDeskOnly, isFloorOnly, landingForInvitation, roleLabel, STAFF_ROLE_GETS } from '../lib/roles';
import * as releaseUnits from '../api/releaseUnits';
import type { RouteStep, StationView } from '../types/production';

/** S2, the Floor and Desk roles (role spec §3.7, §5 item 17; Clayton 6 Dec
 * 2026). The server is the gate; these check that the screens hide what the
 * role cannot use and that the floor's Release takes the floor's own route. */

vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
vi.mock('../api/organizations', () => ({
  getMyOrganization: vi.fn(() => Promise.resolve(null)),
  getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'Single Source US', mark: { url: 'https://app.example/logo.png', alt: 'Single Source US', source: 'shop_profile' } })),
}));
const inviteMember = vi.fn(() => Promise.resolve(undefined));
vi.mock('../api/team', () => ({
  listMembers: vi.fn(() => Promise.resolve([])),
  listInvitations: vi.fn(() => Promise.resolve([])),
  inviteMember: (...args: unknown[]) => inviteMember(...(args as [])),
  revokeInvitation: vi.fn(),
  clearExpiredInvitation: vi.fn(),
  updateMember: vi.fn(),
}));
const step = (position: number, name: string): RouteStep =>
  ({ id: `s${position}`, production_unit_id: 'u-101', position, name, owner_kind: 'station', owner_id: null, state: 'pending', entered_at: null, left_at: null, note: null }) as RouteStep;
let card: StationView;
vi.mock('../api/production', () => ({
  getStationView: vi.fn(() => Promise.resolve(card)),
  resolveBarcode: vi.fn(),
  listStationScans: vi.fn(() => Promise.resolve([])),
  scanArrived: vi.fn(),
  scanDone: vi.fn(),
  holdFromStation: vi.fn(),
  undoScan: vi.fn(),
}));
vi.mock('../api/releaseUnits', () => ({ clearUnitHold: vi.fn(() => Promise.resolve({})), releaseStationHold: vi.fn(() => Promise.resolve({})) }));

function tokenWithRoles(roles: string[]): string {
  const b64 = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ roles }))}.sig`;
}
function signInAs(roles: string[]) {
  setSession({ access_token: tokenWithRoles(roles), token_type: 'bearer', expires_in: 900 });
}

beforeEach(() => {
  localStorage.clear();
  resetProductionShell();
  vi.mocked(releaseUnits.clearUnitHold).mockClear();
  vi.mocked(releaseUnits.releaseStationHold).mockClear();
});
afterEach(() => clearSession());

/** The page shows where the router actually is, so a redirect is visible. */
function Where() {
  return <div data-testid="page">{useLocation().pathname}</div>;
}

function shellAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/production/*" element={<ProductionLayout><Where /></ProductionLayout>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('the role helpers', () => {
  it('Floor is floor-only, Desk is desk-only, an admin is neither', () => {
    expect(isFloorOnly(['floor_worker'])).toBe(true);
    expect(isFloorOnly(['floor_worker', 'order_desk'])).toBe(false);
    expect(isDeskOnly(['order_desk'])).toBe(true);
    expect(isDeskOnly(['order_desk', 'printer_admin'])).toBe(false);
    expect(isFloorOnly(['printer_admin'])).toBe(false);
    expect(roleLabel('floor_worker')).toBe('Floor');
    expect(roleLabel('order_desk')).toBe('Desk');
    expect(landingForInvitation('floor_worker', null)).toBe('/production/floor');
    expect(landingForInvitation('order_desk', null)).toBe('/production/batches');
  });
});

describe('the production shell (§5 item 17)', () => {
  it('Floor sees only the floor in the menu, no Settings and no shop admin', async () => {
    signInAs(['floor_worker']);
    shellAt('/production/floor');
    const nav = await screen.findByRole('navigation', { name: 'Production' });
    expect(within(nav).getByText('Floor')).toBeInTheDocument();
    for (const gone of ['Batches', 'Held', 'All Channel Orders', 'Stocked goods', 'Proposals', 'Products']) {
      expect(within(nav).queryByText(gone)).toBeNull();
    }
    expect(screen.queryByTestId('to-admin-link')).toBeNull();
    expect(screen.queryByTestId('dashboard-link')).toBeNull();
  });

  it('Floor is redirected from /production/batches to the floor', async () => {
    signInAs(['floor_worker']);
    shellAt('/production/batches');
    expect(await screen.findByTestId('page')).toHaveTextContent('/production/floor');
  });

  it('Desk keeps Batches and Held but has no shop admin side', async () => {
    signInAs(['order_desk']);
    shellAt('/production/batches');
    const nav = await screen.findByRole('navigation', { name: 'Production' });
    expect(within(nav).getByText('Batches')).toBeInTheDocument();
    expect(within(nav).getByText('Held')).toBeInTheDocument();
    expect(screen.queryByTestId('to-admin-link')).toBeNull();
    expect(screen.queryByTestId('dashboard-link')).toBeNull();
  });

  it('an admin keeps the shop admin side', async () => {
    signInAs(['printer_admin']);
    shellAt('/production/batches');
    expect(await screen.findByTestId('to-admin-link')).toBeInTheDocument();
  });
});

describe('the invite (Clayton 6 Dec 2026: no default, one line per role)', () => {
  it('lists Floor and Desk, has no role chosen and no Send until one is, then shows what the role gets', async () => {
    signInAs(['printer_admin']);
    render(
      <MemoryRouter>
        <TeamPage />
      </MemoryRouter>,
    );
    const select = (await screen.findAllByRole('combobox'))[0]! as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(within(select).getByRole('option', { name: 'Floor' })).toBeInTheDocument();
    expect(within(select).getByRole('option', { name: 'Desk' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send Invite' })).toBeDisabled();
    expect(screen.queryByTestId('invite-role-gets')).toBeNull();
    for (const [role, line] of Object.entries(STAFF_ROLE_GETS)) {
      await userEvent.selectOptions(select, role);
      expect(screen.getByTestId('invite-role-gets')).toHaveTextContent(line);
    }
    expect(screen.getByRole('button', { name: 'Send Invite' })).toBeEnabled();
  });
});

describe("the floor's Release (role spec §2)", () => {
  const held = (holds: StationView['batch_holds']): StationView =>
    ({
      unit_id: 'u-101', batch_number: 101, stock: '120#', docket_number: null,
      steps: [step(1, 'Prepress'), step(2, 'Press')], expected: step(1, 'Prepress'), expected_scan: 'arrived', held: true, batch_holds: holds, line_holds: [],
    }) as StationView;
  const stationHold = { hold_id: 'h-st', reason: 'person_hold', why: 'plate cracked', detail: '', opened_by: 'CP', opened_at: '2026-12-06T10:00:00Z', step: 'step 1 Prepress', from_station: true };
  const deskHold = { hold_id: 'h-desk', reason: 'needs_config', why: 'no press-run config', detail: '', opened_by: null, opened_at: '2026-12-06T09:00:00Z', step: null, from_station: false };

  async function lookUp() {
    window.localStorage.setItem('teaky.floor.station', 'Prepress');
    window.localStorage.setItem('teaky.floor.person', 'CP');
    render(
      <MemoryRouter>
        <FloorPage />
      </MemoryRouter>,
    );
    await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), 'u-101{enter}');
    await screen.findByTestId('station-card');
  }

  it('Floor releases the station hold through the floor route and never touches the desk hold', async () => {
    signInAs(['floor_worker']);
    card = held([stationHold, deskHold]);
    await lookUp();
    expect(screen.getByTestId('station-held-desk')).toHaveTextContent('the order desk releases the others');
    await userEvent.type(screen.getByLabelText('Release note'), 'new plate made');
    await userEvent.click(screen.getByTestId('station-release'));
    expect(releaseUnits.releaseStationHold).toHaveBeenCalledWith('u-101', 'h-st', { note: 'new plate made', scanned_by: 'CP', station: 'Prepress' });
    expect(releaseUnits.clearUnitHold).not.toHaveBeenCalled();
  });

  it('Floor gets no Release for a hold the floor did not place, and is told the desk releases it', async () => {
    signInAs(['floor_worker']);
    card = held([deskHold]);
    await lookUp();
    expect(screen.queryByTestId('station-release')).toBeNull();
    expect(screen.getByTestId('station-held-next')).toHaveTextContent('the order desk releases it');
  });

  it('Desk releases both: the station hold through the floor route, the other through the desk clear', async () => {
    signInAs(['order_desk']);
    card = held([stationHold, deskHold]);
    await lookUp();
    await userEvent.type(screen.getByLabelText('Release note'), 'sorted out');
    await userEvent.click(screen.getByTestId('station-release'));
    expect(releaseUnits.releaseStationHold).toHaveBeenCalledTimes(1);
    expect(releaseUnits.clearUnitHold).toHaveBeenCalledWith('u-101', 'h-desk', expect.objectContaining({ evidence_kind: 'in_person' }));
  });
});

describe('the order page (role spec FLAG 5: the desk corrects through Void)', () => {
  const actions = () => ({
    productionNotes: '', setProductionNotes: vi.fn(), updatingProduction: false, handleStatusTransition: vi.fn(), handleProductionStatusUpdate: vi.fn(),
    showCancelModal: false, setShowCancelModal: vi.fn(), cancelReason: '', setCancelReason: vi.fn(), cancelling: false, handleCancel: vi.fn(),
  });

  it('Desk is not offered Cancel Order; an admin is', () => {
    signInAs(['order_desk']);
    const { unmount } = render(<OrderStatusActions order={anOrder({ status: 'approved' })} status={actions()} />);
    expect(screen.queryByRole('button', { name: 'Cancel Order' })).toBeNull();
    unmount();
    signInAs(['printer_admin']);
    render(<OrderStatusActions order={anOrder({ status: 'approved' })} status={actions()} />);
    expect(screen.getByRole('button', { name: 'Cancel Order' })).toBeInTheDocument();
  });
});
