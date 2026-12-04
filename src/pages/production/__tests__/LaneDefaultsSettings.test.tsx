import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductionSettingsPage from '../ProductionSettingsPage';
import { ApiError } from '../../../api/client';
import type { LaneDefaults } from '../../../types/customJob';

/** L11 (3 Dec 2026), Andrew's W6 and W9 as settings, not code: the Docket item
 * for custom jobs and each station's name. A person sees the default and why,
 * changes it in one action with a reason, and a later save of the other
 * settings (the lane routes) never carries or overwrites it. */

const routes = { press_run: ['Prepress', 'Press', 'Cut', 'Pack'], stocked_goods: ['Pick', 'Pack'], custom_job: ['Prepress', 'Press', 'Pack'] };
const settings = { split_when_unplaceable: true, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago', production_view: 'cards' as const, bridge_bundles_enabled: false, lane_routes: routes };
type Settings = typeof settings;
const known = (station: string) => ({ station, name: station, renamed: false, why: 'Its known name; nobody has renamed it.' });
const defaults = (): LaneDefaults => ({
  custom_job_docket_item: { item_code: '', why: 'Not set yet: a custom job is not pushed out until it is set.' },
  stations: ['Prepress', 'Press', 'Cut', 'Pack', 'Pick'].map(known),
});

const updateProductionSettings = vi.fn((s: Settings) => Promise.resolve(s));
const setCustomJobDocketItem = vi.fn<(code: string, reason: string) => Promise<LaneDefaults>>();
const renameStation = vi.fn<(station: string, name: string, reason: string) => Promise<LaneDefaults>>();
const getLaneDefaults = vi.fn<() => Promise<LaneDefaults>>();
vi.mock('../../../api/production', () => ({
  getProductionSettings: vi.fn(() => Promise.resolve(settings)),
  updateProductionSettings: (s: Settings) => updateProductionSettings(s),
  getTagRules: vi.fn(() => Promise.resolve({ customer_tags: [] })),
  updateTagRules: vi.fn(),
}));
vi.mock('../../../api/laneDefaults', () => ({
  getLaneDefaults: () => getLaneDefaults(),
  setCustomJobDocketItem: (code: string, reason: string) => setCustomJobDocketItem(code, reason),
  renameStation: (station: string, name: string, reason: string) => renameStation(station, name, reason),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));

beforeEach(() => {
  updateProductionSettings.mockReset();
  updateProductionSettings.mockImplementation((s: Settings) => Promise.resolve(s));
  setCustomJobDocketItem.mockReset();
  renameStation.mockReset();
  getLaneDefaults.mockReset();
  getLaneDefaults.mockResolvedValue(defaults());
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ProductionSettingsPage readOnly={false} />
    </MemoryRouter>,
  );
}

describe('the Docket item for custom jobs (W6)', () => {
  it('shows the default and why, then a person sets it in one action with a reason', async () => {
    const user = userEvent.setup();
    renderPage();
    const block = await screen.findByTestId('custom-job-docket-item');
    expect(within(block).getByTestId('custom-job-docket-item-value')).toHaveTextContent('Not set');
    expect(within(block).getByTestId('custom-job-docket-item-why')).toHaveTextContent('Not set yet: a custom job is not pushed out until it is set.');

    await user.click(within(block).getByRole('button', { name: 'Change…' }));
    await user.type(within(block).getByLabelText('Docket item code'), '19001');
    const save = within(block).getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled(); // a reason is required
    await user.type(within(block).getByLabelText('Why'), 'Andrew, W6');
    setCustomJobDocketItem.mockResolvedValue({ ...defaults(), custom_job_docket_item: { item_code: '19001', why: 'Set by Clayton on 3 Dec 2026: Andrew, W6' } });
    await user.click(save);
    expect(setCustomJobDocketItem).toHaveBeenCalledTimes(1);
    expect(setCustomJobDocketItem).toHaveBeenCalledWith('19001', 'Andrew, W6');
    await waitFor(() => expect(screen.getByTestId('custom-job-docket-item-value')).toHaveTextContent('Item 19001'));
    expect(screen.getByTestId('custom-job-docket-item-why')).toHaveTextContent('Set by Clayton on 3 Dec 2026: Andrew, W6');
    expect(screen.getByText(/Custom jobs now go to Docket as item 19001\. This change is recorded\./)).toBeInTheDocument();
  });

  it("a later save of the lane routes never carries or overwrites the person's choice", async () => {
    const user = userEvent.setup();
    getLaneDefaults.mockResolvedValue({ ...defaults(), custom_job_docket_item: { item_code: '19001', why: 'Set by Clayton on 3 Dec 2026: Andrew, W6' } });
    renderPage();
    await screen.findByTestId('lane-routes');
    const custom = screen.getAllByTestId('lane-route').find((el) => within(el).queryByRole('heading', { name: 'Custom job' }))!;
    await user.click(within(custom).getByRole('button', { name: 'Remove Pack from Custom job' }));
    await user.click(screen.getByRole('button', { name: 'Save routes…' }));
    await user.click(screen.getByRole('button', { name: 'Yes, save the routes' }));
    expect(updateProductionSettings).toHaveBeenCalledTimes(1);
    const body = updateProductionSettings.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(body)).not.toContain('lane_defaults');
    expect(JSON.stringify(body)).not.toContain('19001');
    expect(setCustomJobDocketItem).not.toHaveBeenCalled();
    expect(screen.getByTestId('custom-job-docket-item-value')).toHaveTextContent('Item 19001');
  });

  it("a refusal shows the server's words and keeps the form open", async () => {
    const user = userEvent.setup();
    renderPage();
    const block = await screen.findByTestId('custom-job-docket-item');
    await user.click(within(block).getByRole('button', { name: 'Change…' }));
    await user.type(within(block).getByLabelText('Why'), 'trying');
    setCustomJobDocketItem.mockRejectedValue(new ApiError(422, 'reason: Say why in a few words (at least 3 characters).'));
    await user.click(within(block).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Say why in a few words/)).toBeInTheDocument();
    expect(within(block).getByTestId('lane-default-change')).toBeInTheDocument();
  });
});

describe('station names (W9)', () => {
  it('shows each station and why, renames one with a reason, and the routes show the new name', async () => {
    const user = userEvent.setup();
    renderPage();
    const press = await waitFor(() => screen.getAllByTestId('station-name').find((el) => el.getAttribute('data-station') === 'Press')!);
    expect(press).toHaveTextContent('Its known name; nobody has renamed it.');
    await user.click(within(press).getByRole('button', { name: 'Rename Press' }));
    await user.type(within(press).getByLabelText('New name for Press'), 'Offset 1');
    await user.type(within(press).getByLabelText('Why'), 'Andrew, W9');
    renameStation.mockResolvedValue({
      ...defaults(),
      stations: defaults().stations.map((s) => (s.station === 'Press' ? { station: 'Press', name: 'Offset 1', renamed: true, why: 'Renamed from Press by Clayton on 3 Dec 2026: Andrew, W9' } : s)),
    });
    await user.click(within(press).getByRole('button', { name: 'Save' }));
    expect(renameStation).toHaveBeenCalledWith('Press', 'Offset 1', 'Andrew, W9');
    const renamed = await waitFor(() => {
      const el = screen.getAllByTestId('station-name').find((e) => e.getAttribute('data-station') === 'Press')!;
      expect(el).toHaveTextContent('Offset 1');
      return el;
    });
    expect(renamed).toHaveTextContent('(known as Press)');
    expect(renamed).toHaveTextContent('Renamed from Press by Clayton on 3 Dec 2026: Andrew, W9');
    // The lane route keeps the known station and shows its current name.
    const custom = screen.getAllByTestId('lane-route').find((el) => within(el).queryByRole('heading', { name: 'Custom job' }))!;
    const second = within(custom).getAllByTestId('route-step')[1];
    const select = within(second).getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('Press');
    expect(select.selectedOptions[0].textContent).toBe('Offset 1');
  });

  it('when the lane defaults cannot be read, the rest of the page still works', async () => {
    getLaneDefaults.mockRejectedValue(new ApiError(500, 'boom'));
    renderPage();
    expect(await screen.findByTestId('lane-defaults-unread')).toHaveTextContent('The custom-job and station settings could not be read just now.');
    expect(screen.getByTestId('lane-routes')).toBeInTheDocument();
  });
});
