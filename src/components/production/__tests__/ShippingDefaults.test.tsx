import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/client';
import ShippingDefaults, { refusedText, savedText } from '../ShippingDefaults';

/** Shipping defaults (rev 48 walk, 30 Nov 2026, item 8): the block reads the
 * shop's whole press-run configuration, Save sends it back whole with only
 * the three shipping fields changed (the route replaces the configuration),
 * and the answer renders beside the button — saved, nothing changed, or
 * refused. A role without the permission is told so. */

const config = {
  stocked_goods_prefixes: ['PLU', 'GC'],
  docket_item_codes: { '14pt': 'BC14' },
  shipping_csv: { enabled: true, ups_account: '', billing_option: '', service_type: '', residential: 'N', fixed_columns: { bill4: 'x' } },
};
const getPressRunConfigFull = vi.fn(() => Promise.resolve(structuredClone(config)));
const seedPressRunConfig = vi.fn((_c: unknown, _d: boolean) => Promise.resolve({ dry_run: false, changed_keys: ['shipping_csv'], written: true }));
vi.mock('../../../api/production', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/production')>()),
  getPressRunConfigFull: () => getPressRunConfigFull(),
  seedPressRunConfig: (...a: unknown[]) => seedPressRunConfig(...(a as [unknown, boolean])),
}));

beforeEach(() => {
  getPressRunConfigFull.mockClear();
  seedPressRunConfig.mockClear();
});

describe('the shipping defaults block', () => {
  it('saves the three fields by sending the whole configuration back, patched, and says so beside the button', async () => {
    render(<ShippingDefaults />);
    await waitFor(() => expect(screen.getByTestId('shipping-ups_account')).not.toBeDisabled());
    expect(screen.getByTestId('shipping-defaults-blank')).toHaveTextContent('Not set: UPS account, Billing option, Service');
    await userEvent.type(screen.getByTestId('shipping-ups_account'), ' 1A2B3C ');
    await userEvent.type(screen.getByTestId('shipping-billing_option'), 'Bill to Third Party');
    await userEvent.type(screen.getByTestId('shipping-service_type'), 'GND');
    await userEvent.click(screen.getByTestId('shipping-defaults-save'));
    await screen.findByTestId('shipping-defaults-result');
    expect(seedPressRunConfig).toHaveBeenCalledTimes(1);
    const [sent, dryRun] = seedPressRunConfig.mock.calls[0];
    expect(dryRun).toBe(false);
    expect(sent).toEqual({
      stocked_goods_prefixes: ['PLU', 'GC'],
      docket_item_codes: { '14pt': 'BC14' },
      shipping_csv: { enabled: true, ups_account: '1A2B3C', billing_option: 'Bill to Third Party', service_type: 'GND', residential: 'N', fixed_columns: { bill4: 'x' } },
    });
    expect(screen.getByTestId('shipping-defaults-result')).toHaveAttribute('data-result', 'done');
    expect(screen.getByTestId('shipping-defaults-result')).toHaveTextContent('Shipping defaults saved');
    expect(screen.queryByTestId('shipping-defaults-blank')).toBeNull();
  });

  it('shows a refusal beside the button and keeps the fields', async () => {
    seedPressRunConfig.mockImplementationOnce(() => Promise.reject(new ApiError(403, 'Forbidden')));
    render(<ShippingDefaults />);
    await waitFor(() => expect(screen.getByTestId('shipping-ups_account')).not.toBeDisabled());
    await userEvent.type(screen.getByTestId('shipping-ups_account'), '1A2B3C');
    await userEvent.click(screen.getByTestId('shipping-defaults-save'));
    const result = await screen.findByTestId('shipping-defaults-result');
    expect(result).toHaveAttribute('data-result', 'refused');
    expect(result).toHaveTextContent('only a printer admin sets the shipping defaults');
    expect(screen.getByTestId('shipping-ups_account')).toHaveValue('1A2B3C');
  });

  it('tells a role without the permission that it cannot read or set them', async () => {
    getPressRunConfigFull.mockImplementationOnce(() => Promise.reject(new ApiError(403, 'Forbidden')));
    render(<ShippingDefaults />);
    expect(await screen.findByTestId('shipping-defaults-unavailable')).toHaveTextContent('Only a printer admin');
    expect(screen.queryByTestId('shipping-defaults-save')).toBeNull();
  });

  it('words the answers', () => {
    expect(savedText(['shipping_csv'])).toMatch(/saved/);
    expect(savedText([])).toMatch(/Nothing changed/);
    expect(refusedText(new ApiError(409, 'busy'))).toBe('Not saved (409) — busy');
    expect(refusedText(new Error('offline'))).toMatch(/unchanged/);
  });
});
