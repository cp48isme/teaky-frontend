import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CustomJobsPage from '../CustomJobsPage';
import { ApiError } from '../../../api/client';
import { ACCEPT_REASON, withVendorStep } from '../../../lib/customJobs';
import { forbiddenWordsIn } from '../../../lib/plainWords';
import type { CustomJobWaiting, LineJobSpec, RouteEditStep, RouteStepRead } from '../../../types/customJob';

/** A custom job's specification and its vendor step (backend #376 E3/E4;
 * rulings L4 and L11, DRAFT): each value with its source in words, Change in
 * one action with a reason, a DocketManager value only a suggestion with
 * Accept, frozen after push-out with the sentence; "Add a vendor step" while
 * route editing is open, the closed sentence while it is not. */

const CLOSED = 'Route editing opens after its review; until then a job keeps the route it was given. Nothing was changed.';
const route: RouteStepRead[] = [
  { position: 1, name: 'Prepress', owner_kind: 'station', vendor_name: '', state: 'pending', state_words: 'Not reached yet', due_back: null },
  { position: 2, name: 'Press', owner_kind: 'station', vendor_name: '', state: 'pending', state_words: 'Not reached yet', due_back: null },
];
const job = (overrides: Partial<CustomJobWaiting> = {}): CustomJobWaiting => ({
  unit_id: 'u-cj-1',
  scan_code: 'RHTF48RG',
  order_id: 'o-1',
  order_number: 'ORD-77',
  reference: 'ORD-77',
  lines: [{ line_item_id: 'l-1', product: 'BR-TRI', quantity: 1, pack_size: 1, pieces: 1 }],
  spec_summary: 'No specification is recorded for this product yet.',
  why_code: 'stored_lane',
  why: 'Its line is on the custom job lane: a one-off, made as its own job and never ganged with other orders.',
  open_holds: [],
  route,
  route_edit: { open: false, sentence: CLOSED },
  ...overrides,
});
const notSet = (field: string, label: string) => ({ field, label, value: '', source: null, why: 'Not set. A missing value never stops the push-out.', suggestions: [] });
const spec = (overrides: Partial<LineJobSpec> = {}): LineJobSpec => ({
  line_item_id: 'l-1',
  production_unit_id: 'u-cj-1',
  editable: true,
  frozen: '',
  fields: [
    { field: 'material', label: 'Material', value: '100# Gloss Text', source: 'product', why: "From the product's specification; a person can change it.", suggestions: [] },
    notSet('finished_size', 'Finished size'),
    notSet('sides_colours', 'Sides and colours'),
    {
      ...notSet('finishing', 'Finishing'),
      suggestions: [{ value: 'Tri-fold', source: 'docket', why: "Suggested from the product's DocketManager history on 3 Dec 2026; not used until a person accepts it.", suggested_at: '2026-12-03T15:00:00Z' }],
    },
    notSet('vendor', 'Vendor'),
    notSet('due_date', 'Due date'),
    notSet('notes', 'Notes'),
    notSet('other', 'Other'),
  ],
  ...overrides,
});

const listCustomJobs = vi.fn<() => Promise<CustomJobWaiting[]>>();
const getJobSpec = vi.fn<(lineId: string) => Promise<LineJobSpec>>();
const changeJobSpec = vi.fn<(lineId: string, field: string, value: string, reason: string) => Promise<LineJobSpec>>();
const changeRoute = vi.fn<(unitId: string, steps: RouteEditStep[], reason: string) => Promise<RouteStepRead[]>>();
vi.mock('../../../api/laneDefaults', () => ({ listCustomJobs: () => listCustomJobs() }));
vi.mock('../../../api/customJobs', () => ({
  getJobSpec: (lineId: string) => getJobSpec(lineId),
  changeJobSpec: (lineId: string, field: string, value: string, reason: string) => changeJobSpec(lineId, field, value, reason),
  changeRoute: (unitId: string, steps: RouteEditStep[], reason: string) => changeRoute(unitId, steps, reason),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));

beforeEach(() => {
  listCustomJobs.mockReset();
  getJobSpec.mockReset();
  changeJobSpec.mockReset();
  changeRoute.mockReset();
});

function renderPage() {
  return render(
    <MemoryRouter>
      <CustomJobsPage />
    </MemoryRouter>,
  );
}

function fieldRow(name: string): HTMLElement {
  const row = screen.getAllByTestId('job-spec-field').find((el) => el.getAttribute('data-field') === name);
  if (!row) throw new Error(`no field ${name}`);
  return row;
}

describe('a custom job specification', () => {
  it('shows each value with its source in words; Change needs a reason and is one action', async () => {
    listCustomJobs.mockResolvedValue([job()]);
    getJobSpec.mockResolvedValue(spec());
    const changed = spec();
    changed.fields[0] = { ...changed.fields[0], value: '80# Silk Cover', source: 'person', why: 'Set by Ana on 4 Dec 2026: Customer asked for silk' };
    changeJobSpec.mockResolvedValue(changed);
    const { container } = renderPage();
    await userEvent.click(await screen.findByTestId('job-spec-open'));
    expect(getJobSpec).toHaveBeenCalledWith('l-1');
    await screen.findByTestId('job-spec');
    const material = within(fieldRow('material'));
    expect(material.getByTestId('job-spec-value')).toHaveTextContent('100# Gloss Text');
    expect(material.getByTestId('job-spec-why')).toHaveTextContent("From the product's specification; a person can change it.");
    expect(within(fieldRow('other')).getByTestId('job-spec-why')).toHaveTextContent('Not set. A missing value never stops the push-out.');

    await userEvent.click(material.getByRole('button', { name: 'Change Material' }));
    const form = within(fieldRow('material')).getByTestId('job-spec-change');
    const value = within(form).getByLabelText('New Material');
    await userEvent.clear(value);
    await userEvent.type(value, '80# Silk Cover');
    const save = within(form).getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    await userEvent.type(within(form).getByLabelText('Why'), 'Customer asked for silk');
    await userEvent.click(save);
    expect(changeJobSpec).toHaveBeenCalledTimes(1);
    expect(changeJobSpec).toHaveBeenCalledWith('l-1', 'material', '80# Silk Cover', 'Customer asked for silk');
    await waitFor(() => expect(within(fieldRow('material')).getByTestId('job-spec-why')).toHaveTextContent('Set by Ana on 4 Dec 2026: Customer asked for silk'));
    expect(screen.getByRole('status')).toHaveTextContent('Material changed.');
    expect(container.textContent).not.toMatch(/custom_job|stored_lane|sides_colours|finished_size/);
    expect(forbiddenWordsIn(container.textContent ?? '')).toEqual([]);
  });

  it('a DocketManager value is a suggestion; Accept is a person\'s change with its reason', async () => {
    listCustomJobs.mockResolvedValue([job()]);
    getJobSpec.mockResolvedValue(spec());
    changeJobSpec.mockResolvedValue(spec());
    renderPage();
    await userEvent.click(await screen.findByTestId('job-spec-open'));
    await screen.findByTestId('job-spec');
    const finishing = within(fieldRow('finishing'));
    expect(finishing.getByTestId('job-spec-value')).toHaveTextContent('—');
    expect(finishing.getByTestId('job-spec-suggestion')).toHaveTextContent('Suggestion: Tri-fold');
    expect(finishing.getByTestId('job-spec-suggestion')).toHaveTextContent('not used until a person accepts it');
    await userEvent.click(finishing.getByRole('button', { name: 'Accept Tri-fold for Finishing' }));
    expect(changeJobSpec).toHaveBeenCalledWith('l-1', 'finishing', 'Tri-fold', ACCEPT_REASON);
  });

  it('after push-out: the sentence in place of every Change', async () => {
    const frozen = 'Job ORD-77 was pushed out on 4 Dec 2026 by Ana; its specification is frozen so it stays as it was sent. To change it now, correct it in DocketManager and tell Ana, or add a note on the batch page.';
    listCustomJobs.mockResolvedValue([job()]);
    getJobSpec.mockResolvedValue(spec({ editable: false, frozen }));
    renderPage();
    await userEvent.click(await screen.findByTestId('job-spec-open'));
    expect(await screen.findByTestId('job-spec-frozen')).toHaveTextContent(frozen);
    expect(within(screen.getByTestId('job-spec')).queryByRole('button', { name: /Change|Accept/ })).toBeNull();
  });

  it('a refused change shows the server sentence and keeps the form open', async () => {
    listCustomJobs.mockResolvedValue([job()]);
    getJobSpec.mockResolvedValue(spec());
    changeJobSpec.mockRejectedValue(new ApiError(409, 'Job ORD-77 was pushed out on 4 Dec 2026 by Ana; its specification is frozen so it stays as it was sent.'));
    renderPage();
    await userEvent.click(await screen.findByTestId('job-spec-open'));
    await screen.findByTestId('job-spec');
    await userEvent.click(within(fieldRow('notes')).getByRole('button', { name: 'Change Notes' }));
    const form = within(fieldRow('notes')).getByTestId('job-spec-change');
    await userEvent.type(within(form).getByLabelText('New Notes'), 'Rush');
    await userEvent.type(within(form).getByLabelText('Why'), 'Customer called');
    await userEvent.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('its specification is frozen');
    expect(within(fieldRow('notes')).getByTestId('job-spec-change')).toBeInTheDocument();
  });
});

describe('a vendor step on a custom job', () => {
  it('while route editing is closed: the route in words and the sentence, no button', async () => {
    listCustomJobs.mockResolvedValue([job()]);
    renderPage();
    const routeBox = await screen.findByTestId('job-route');
    expect(within(routeBox).getAllByTestId('job-route-step').map((li) => li.textContent)).toEqual(['Prepress: Not reached yet', 'Press: Not reached yet']);
    expect(within(routeBox).getByTestId('route-edit-closed')).toHaveTextContent(CLOSED);
    expect(within(routeBox).queryByRole('button', { name: 'Add a vendor step' })).toBeNull();
  });

  it('open: one action with a reason adds the vendor step, shown as not sent yet', async () => {
    listCustomJobs.mockResolvedValue([job({ route_edit: { open: true, sentence: '' } })]);
    changeRoute.mockResolvedValue([...route, { position: 3, name: 'Foil stamping', owner_kind: 'vendor', vendor_name: 'Acme Foil', state: 'pending', state_words: 'Not sent yet', due_back: null }]);
    const { container } = renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Add a vendor step' }));
    const form = screen.getByTestId('vendor-step-form');
    await userEvent.type(within(form).getByLabelText('What the vendor does'), 'Foil stamping');
    await userEvent.type(within(form).getByLabelText('Vendor'), 'Acme Foil');
    const days = within(form).getByLabelText('Days at the vendor');
    await userEvent.clear(days);
    await userEvent.type(days, '5');
    const add = within(form).getByRole('button', { name: 'Add' });
    expect(add).toBeDisabled();
    await userEvent.type(within(form).getByLabelText('Why'), 'Foil goes out to Acme');
    await userEvent.click(add);
    expect(changeRoute).toHaveBeenCalledWith(
      'u-cj-1',
      [
        { name: 'Prepress', owner_kind: 'station' },
        { name: 'Press', owner_kind: 'station' },
        { name: 'Foil stamping', owner_kind: 'vendor', vendor_name: 'Acme Foil', lead_time_days: 5 },
      ],
      'Foil goes out to Acme',
    );
    await waitFor(() => expect(screen.getAllByTestId('job-route-step')).toHaveLength(3));
    expect(screen.getAllByTestId('job-route-step')[2]).toHaveTextContent('Foil stamping — vendor Acme Foil: Not sent yet');
    expect(screen.getByRole('status')).toHaveTextContent('Vendor step added.');
    expect(forbiddenWordsIn(container.textContent ?? '')).toEqual([]);
  });

  it('a refusal (closed on the server, or pushed out) shows its sentence', async () => {
    listCustomJobs.mockResolvedValue([job({ route_edit: { open: true, sentence: '' } })]);
    changeRoute.mockRejectedValue(new ApiError(403, CLOSED));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Add a vendor step' }));
    const form = screen.getByTestId('vendor-step-form');
    await userEvent.type(within(form).getByLabelText('What the vendor does'), 'Foil stamping');
    await userEvent.type(within(form).getByLabelText('Vendor'), 'Acme Foil');
    await userEvent.type(within(form).getByLabelText('Why'), 'Foil goes out to Acme');
    await userEvent.click(within(form).getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(CLOSED);
  });

  it('keeps an existing vendor step by its vendor name', () => {
    expect(
      withVendorStep([{ position: 1, name: 'Die cut', owner_kind: 'vendor', vendor_name: 'Cutters Inc', state: 'pending', state_words: 'Not sent yet', due_back: null }], { name: 'Foil', vendorName: 'Acme', days: 2 }),
    ).toEqual([
      { name: 'Die cut', owner_kind: 'vendor', vendor_name: 'Cutters Inc' },
      { name: 'Foil', owner_kind: 'vendor', vendor_name: 'Acme', lead_time_days: 2 },
    ]);
  });
});
