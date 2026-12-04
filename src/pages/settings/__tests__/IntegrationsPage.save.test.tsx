import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import IntegrationsPage from '../IntegrationsPage';
import { getMISSettings, updateMISSettings } from '../../../api/mis';
import { withoutBlankSecrets, type MISSettings } from '../../../types/mis';

// 4 Dec 2026 (FLAG 2): a save carries a reason, never sends an empty key, and
// sends the mask it was given back unchanged; the page says whether the
// auto-push switch is a saved setting or the default.

const saved: MISSettings = {
  mis_provider: 'docketmanager',
  mis_config: {
    account_url: 'https://dm.example.invalid',
    api_key: '********',
    webhook_secret: null,
    queue_mapping: {},
    auto_push_on_approval: false,
  },
  auto_push_on_approval_source: 'default',
};

vi.mock('../../../api/mis', () => ({
  getMISSettings: vi.fn(),
  updateMISSettings: vi.fn(),
  testMISConnection: vi.fn(),
  getQueueMappings: vi.fn(() => Promise.resolve({ queue_mapping: {} })),
  updateQueueMappings: vi.fn(),
  getSyncLog: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../../api/quickbooks', () => ({
  getQuickBooksStatus: vi.fn(() =>
    Promise.resolve({ connected: false, status: 'disconnected', realm_id: null, connected_at: null }),
  ),
  getQuickBooksConnectUrl: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPage(settings: MISSettings) {
  vi.mocked(getMISSettings).mockResolvedValue(settings);
  vi.mocked(updateMISSettings).mockResolvedValue({
    ...settings,
    auto_push_on_approval_source: 'set',
  });
  render(
    <MemoryRouter>
      <IntegrationsPage />
    </MemoryRouter>,
  );
}

describe('saving the MIS settings', () => {
  it('says the auto-push switch is the default until a save stores it', async () => {
    renderPage(saved);
    expect(await screen.findByTestId('auto-push-source')).toHaveTextContent(
      'Not saved yet: the default (off) applies until you save.',
    );
  });

  it('needs a reason, sends it, and sends the mask back while leaving out an empty key', async () => {
    renderPage(saved);
    const save = await screen.findByRole('button', { name: 'Save Settings' });
    expect(save).toBeDisabled();
    expect(screen.getByTestId('save-reason-hint')).toHaveTextContent('Add a reason for this change.');

    fireEvent.change(screen.getByLabelText('Reason for this change'), {
      target: { value: '  Set auto-push explicitly  ' },
    });
    expect(save).toBeEnabled();
    expect(screen.queryByTestId('save-reason-hint')).toBeNull();
    fireEvent.click(save);

    await waitFor(() => expect(updateMISSettings).toHaveBeenCalledTimes(1));
    const body = vi.mocked(updateMISSettings).mock.calls[0][0];
    expect(body.reason).toBe('Set auto-push explicitly');
    expect(body.mis_provider).toBe('docketmanager');
    const config = body.mis_config as Record<string, unknown>;
    expect(config.api_key).toBe('********');
    expect('webhook_secret' in config).toBe(false);
    expect(config.auto_push_on_approval).toBe(false);
    expect(await screen.findByTestId('auto-push-source')).toHaveTextContent('Saved setting.');
  });
});

describe('withoutBlankSecrets', () => {
  it('leaves out empty and null keys and keeps a typed or masked one', () => {
    expect(
      withoutBlankSecrets({
        account_url: 'https://dm.example.invalid',
        api_key: '',
        webhook_secret: null,
        queue_mapping: {},
        auto_push_on_approval: true,
      }),
    ).toEqual({
      account_url: 'https://dm.example.invalid',
      queue_mapping: {},
      auto_push_on_approval: true,
    });
    expect(
      withoutBlankSecrets({ api_token: 'new-token', shop_email: 's@example.com', auto_push_on_approval: false }),
    ).toEqual({ api_token: 'new-token', shop_email: 's@example.com', auto_push_on_approval: false });
    expect(withoutBlankSecrets({ webhook_url: 'https://x.example.invalid', webhook_secret: '********' })).toEqual({
      webhook_url: 'https://x.example.invalid',
      webhook_secret: '********',
    });
  });
});
