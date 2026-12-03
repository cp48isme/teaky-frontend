import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CustomJobsPage from '../CustomJobsPage';
import { holdWords, lineWords } from '../../../lib/customJobs';
import { ApiError } from '../../../api/client';
import { NO_FLOOR_ROLE } from '../../../lib/productionAccess';
import { forbiddenWordsIn } from '../../../lib/plainWords';
import type { CustomJobWaiting } from '../../../types/customJob';

/** The custom jobs waiting for push-out (#376's merge condition; ruling 3 Dec
 * 2026 night, item 2): each in plain words — order, line, spec, why — with
 * "Push out" leading to the existing confirm page. */

const unset = 'No Docket item is set for custom jobs, so nothing was sent. Set the Docket item for custom jobs in Production settings, then push it out again.';
const job = (overrides: Partial<CustomJobWaiting> = {}): CustomJobWaiting => ({
  unit_id: 'u-cj-1',
  scan_code: 'RHTF48RG',
  order_id: 'o-1',
  order_number: 'ORD-77',
  reference: 'ORD-77-J1',
  lines: [{ line_item_id: 'l-1', product: 'WS_LAUNCH_BANNER', quantity: 2, pack_size: 1, pieces: 2 }],
  spec_summary: 'No specification is recorded for this product yet.',
  why_code: 'stored_lane',
  why: 'Its line is on the custom job lane: a one-off, made as its own job and never ganged with other orders.',
  open_holds: [],
  ...overrides,
});

const listCustomJobs = vi.fn<() => Promise<CustomJobWaiting[]>>();
vi.mock('../../../api/laneDefaults', () => ({ listCustomJobs: () => listCustomJobs() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));

beforeEach(() => {
  listCustomJobs.mockReset();
});

function renderPage() {
  return render(
    <MemoryRouter>
      <CustomJobsPage />
    </MemoryRouter>,
  );
}

describe('custom jobs waiting for push-out', () => {
  it('lists each job in words with Push out to the existing confirm page, and no raw code', async () => {
    listCustomJobs.mockResolvedValue([job(), job({ unit_id: 'u-cj-2', reference: 'ORD-77-J2', lines: [{ line_item_id: 'l-2', product: 'Menu, specialty paper', quantity: 4, pack_size: 25, pieces: 100 }], spec_summary: 'Stock 100# UC · 2-sided' })]);
    const { container } = renderPage();
    const rows = await screen.findAllByTestId('custom-job');
    expect(rows).toHaveLength(2);
    const first = within(rows[0]);
    expect(first.getByRole('heading', { name: 'Order ORD-77' })).toBeInTheDocument();
    expect(first.getByText('job ORD-77-J1')).toBeInTheDocument();
    expect(first.getByTestId('custom-job-line')).toHaveTextContent('WS_LAUNCH_BANNER · 2');
    expect(first.getByTestId('custom-job-spec')).toHaveTextContent('No specification is recorded for this product yet.');
    expect(first.getByTestId('custom-job-why')).toHaveTextContent('Why a custom job: Its line is on the custom job lane');
    expect(first.getByRole('link', { name: 'Push out' })).toHaveAttribute('href', '/production/batches/u-cj-1/push-out');
    expect(within(rows[1]).getByTestId('custom-job-line')).toHaveTextContent('Menu, specialty paper · 4 × 25 (100 pieces)');
    expect(within(rows[1]).getByTestId('custom-job-spec')).toHaveTextContent('Stock 100# UC · 2-sided');
    expect(within(rows[1]).getByRole('link', { name: 'Push out' })).toHaveAttribute('href', '/production/batches/u-cj-2/push-out');
    expect(container.textContent).not.toMatch(/custom_job|stored_lane/);
    expect(forbiddenWordsIn(container.textContent ?? '')).toEqual([]);
  });

  it('a refused push-out shows on the job in words: the Docket item is not set', async () => {
    listCustomJobs.mockResolvedValue([job({ open_holds: [{ hold_id: 'h-1', reason: 'needs_config', detail: unset, line_item_id: null, case_key: 'config:docket', prior_decision: null }] })]);
    const { container } = renderPage();
    const holds = await screen.findByTestId('custom-job-holds');
    expect(holds).toHaveTextContent(`Docket setup missing: ${unset}`);
    expect(container.textContent).not.toContain('needs_config');
  });

  it('none waiting says so', async () => {
    listCustomJobs.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByTestId('no-custom-jobs')).toHaveTextContent('No custom jobs are waiting for push-out.');
  });

  it('a caller without the push-out permission is told so, not shown an error code', async () => {
    listCustomJobs.mockRejectedValue(new ApiError(403, 'Insufficient permissions'));
    renderPage();
    expect(await screen.findByTestId('no-floor-role')).toHaveTextContent(NO_FLOOR_ROLE);
  });

  it('the words helpers', () => {
    expect(lineWords({ line_item_id: 'l', product: 'Banner', quantity: 1, pack_size: 1, pieces: 1 })).toBe('Banner · 1');
    expect(holdWords({ hold_id: 'h', reason: 'person_hold', detail: null, line_item_id: null, case_key: null, prior_decision: null })).toBe('Held by a person');
    expect(holdWords({ hold_id: 'h', reason: 'some_new_reason', detail: 'Why', line_item_id: null, case_key: null, prior_decision: null })).toBe('Held: Why');
  });
});
