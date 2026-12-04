import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductionSettingsPage from '../ProductionSettingsPage';
import { changedLanes, moveStep } from '../../../lib/lanes';
import { ApiError } from '../../../api/client';
import { forbiddenWordsIn } from '../../../lib/plainWords';

/** L11 (3 Dec 2026): shop admins edit the default route per lane themselves
 * on the production settings screen — each lane in plain words with its
 * stations; add, remove, reorder or change a station; save with a
 * confirmation; a refusal in the server's own words. */

const routes = { press_run: ['Prepress', 'Press', 'Cut', 'Pack'], stocked_goods: ['Pick', 'Pack'], custom_job: ['Prepress', 'Press', 'Pack'] };
const settings = { split_when_unplaceable: true, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago', production_view: 'cards' as const, bridge_bundles_enabled: false, lane_routes: routes };
type Settings = typeof settings;
const updateProductionSettings = vi.fn((s: Settings) => Promise.resolve(s));
vi.mock('../../../api/production', () => ({
  getProductionSettings: vi.fn(() => Promise.resolve(settings)),
  updateProductionSettings: (s: Settings) => updateProductionSettings(s),
  getTagRules: vi.fn(() => Promise.resolve({ customer_tags: [] })),
  updateTagRules: vi.fn(),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));

beforeEach(() => {
  updateProductionSettings.mockReset();
  updateProductionSettings.mockImplementation((s: Settings) => Promise.resolve(s));
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ProductionSettingsPage readOnly={false} />
    </MemoryRouter>,
  );
}

function lane(name: string): HTMLElement {
  const found = screen.getAllByTestId('lane-route').find((el) => within(el).queryByRole('heading', { name }));
  if (!found) throw new Error(`no lane ${name}`);
  return found;
}

describe('lane routes on the production settings screen', () => {
  it('lists every lane in plain words with its stations, and no raw code', async () => {
    const { container } = renderPage();
    await screen.findByTestId('lane-routes');
    expect(screen.getAllByTestId('lane-route').map((el) => within(el).getByRole('heading').textContent)).toEqual(['Press run', 'Stocked goods', 'Custom job']);
    expect(within(lane('Custom job')).getAllByTestId('route-step').map((li) => (within(li).getByRole('combobox') as HTMLSelectElement).value)).toEqual(['Prepress', 'Press', 'Pack']);
    expect(forbiddenWordsIn(within(screen.getByTestId('lane-routes')).getByText('Route for each lane').closest('section')?.textContent ?? '')).toEqual([]);
    expect(container.textContent).not.toContain('custom_job');
  });

  it('adds, removes, reorders and changes stations, confirms naming the change, then writes the whole resource', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId('lane-routes');
    const custom = () => lane('Custom job');
    // Add Cut, move it before Pack, change Prepress to Pick, remove Press.
    await user.selectOptions(within(custom()).getByRole('combobox', { name: 'Station to add to Custom job' }), 'Cut');
    await user.click(within(custom()).getByRole('button', { name: 'Add station to Custom job' }));
    await user.click(within(custom()).getByRole('button', { name: 'Move Cut earlier in Custom job' }));
    await user.selectOptions(within(custom()).getByRole('combobox', { name: 'Custom job step 1' }), 'Pick');
    await user.click(within(custom()).getByRole('button', { name: 'Remove Press from Custom job' }));
    expect(updateProductionSettings).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save routes…' }));
    const dialog = screen.getByRole('dialog', { name: 'Save the lane routes' });
    expect(within(dialog).getAllByTestId('lane-route-change').map((li) => li.textContent)).toEqual(['Custom job: Prepress → Press → Pack becomes Pick → Cut → Pack']);
    expect(updateProductionSettings).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Yes, save the routes' }));
    await waitFor(() =>
      expect(updateProductionSettings).toHaveBeenLastCalledWith({ ...settings, lane_routes: { ...routes, custom_job: ['Pick', 'Cut', 'Pack'] } }),
    );
    expect(await screen.findByText('Routes saved. New batches get them; batches already made keep theirs. This change is recorded.')).toBeInTheDocument();
  });

  it('Not now sends nothing; Save is off until something changed', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId('lane-routes');
    expect(screen.getByRole('button', { name: 'Save routes…' })).toBeDisabled();
    await user.click(within(lane('Press run')).getByRole('button', { name: 'Remove Cut from Press run' }));
    await user.click(screen.getByRole('button', { name: 'Save routes…' }));
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog', { name: 'Save the lane routes' })).toBeNull();
    expect(updateProductionSettings).not.toHaveBeenCalled();
  });

  it('a refusal is shown in the server\'s own words and the edit stays on screen', async () => {
    const user = userEvent.setup();
    updateProductionSettings.mockImplementation(() => Promise.reject(new ApiError(422, 'stocked_goods: List should have at least 1 item after validation, not 0')));
    renderPage();
    await screen.findByTestId('lane-routes');
    await user.click(within(lane('Stocked goods')).getByRole('button', { name: 'Remove Pick from Stocked goods' }));
    await user.click(within(lane('Stocked goods')).getByRole('button', { name: 'Remove Pack from Stocked goods' }));
    expect(within(lane('Stocked goods')).getByText('No stations: a route needs at least one.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save routes…' }));
    await user.click(screen.getByRole('button', { name: 'Yes, save the routes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('stocked_goods: List should have at least 1 item after validation, not 0');
    expect(within(lane('Stocked goods')).queryAllByTestId('route-step')).toHaveLength(0);
  });

  it('the pure helpers', () => {
    expect(moveStep(['A', 'B', 'C'], 2, -1)).toEqual(['A', 'C', 'B']);
    expect(moveStep(['A', 'B'], 0, -1)).toEqual(['A', 'B']);
    expect(changedLanes(routes, { ...routes, press_run: ['Press'] })).toEqual(['press_run']);
    expect(changedLanes(routes, routes)).toEqual([]);
  });
});
