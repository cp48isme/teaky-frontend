import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import IntegrationsPage from '../IntegrationsPage';
import { getMISSettings, testMISConnection, updateMISSettings } from '../../../api/mis';
import { ApiError, detailText } from '../../../api/client';
import type { MISSettings } from '../../../types/mis';

// 23 Dec 2026 (Guardian, item B): the staff Integrations page prints the
// server's sentence when a connection test fails and when a save is refused.

const saved: MISSettings = {
  mis_provider: 'docketmanager',
  mis_config: {
    account_url: 'https://dm.example.invalid',
    api_key: '********',
    webhook_secret: null,
    queue_mapping: {},
    auto_push_on_approval: false,
  },
  auto_push_on_approval_source: 'set',
};

const TEST_SENTENCE =
  'The DocketManager account URL must start with https://; it is http. The connection was not tested.';
const SAVE_SENTENCE =
  'The DocketManager account URL must start with https://; it is http. Nothing was saved, because every request to it carries the DocketManager key.';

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

function renderPage() {
  vi.mocked(getMISSettings).mockResolvedValue(saved);
  render(
    <MemoryRouter>
      <IntegrationsPage />
    </MemoryRouter>,
  );
}

async function pressTest() {
  fireEvent.click(await screen.findByRole('button', { name: 'Test Connection' }));
}

async function pressSave() {
  fireEvent.change(await screen.findByLabelText('Reason for this change'), {
    target: { value: 'Point at the new account' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }));
  await waitFor(() => expect(updateMISSettings).toHaveBeenCalledTimes(1));
}

describe('a failed connection test', () => {
  it('prints details.error under "Connection failed"', async () => {
    vi.mocked(testMISConnection).mockResolvedValue({ connected: false, details: { error: TEST_SENTENCE } });
    renderPage();
    await pressTest();

    const failed = await screen.findByText(/Connection failed/);
    const detail = screen.getByTestId('connection-error-detail');
    expect(detail).toHaveTextContent(TEST_SENTENCE);
    // Under the heading, in the same box.
    expect(failed.parentElement).toContainElement(detail);
    expect(failed.compareDocumentPosition(detail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('prints the sentence as text, never as HTML', async () => {
    const markup = '<b>bold</b> <img src=x onerror="alert(1)"> The connection was not tested.';
    vi.mocked(testMISConnection).mockResolvedValue({ connected: false, details: { error: markup } });
    renderPage();
    await pressTest();

    const detail = await screen.findByTestId('connection-error-detail');
    expect(detail.textContent).toBe(markup);
    expect(detail.querySelector('b, img')).toBeNull();
  });

  it('shows "Connection failed" and nothing else when details.error is absent', async () => {
    vi.mocked(testMISConnection).mockResolvedValue({ connected: false, details: null });
    renderPage();
    await pressTest();

    const failed = await screen.findByText(/Connection failed/);
    expect(screen.queryByTestId('connection-error-detail')).toBeNull();
    expect(failed.parentElement?.textContent?.trim()).toBe('✗ Connection failed');
  });

  it('shows nothing else when details carries no string error', async () => {
    vi.mocked(testMISConnection).mockResolvedValue({ connected: false, details: { error: 42, reason: 'x' } });
    renderPage();
    await pressTest();

    const failed = await screen.findByText(/Connection failed/);
    expect(screen.queryByTestId('connection-error-detail')).toBeNull();
    expect(failed.parentElement?.textContent?.trim()).toBe('✗ Connection failed');
  });
});

describe('a refused save', () => {
  it('prints the 422 detail when it is a sentence', async () => {
    vi.mocked(updateMISSettings).mockRejectedValue(
      new ApiError(422, detailText({ detail: SAVE_SENTENCE }) ?? 'Request failed'),
    );
    renderPage();
    await pressSave();

    expect(await screen.findByText(`Failed to save settings: ${SAVE_SENTENCE}`)).toBeInTheDocument();
  });

  it('prints the 422 detail when it is the validation list', async () => {
    const body = {
      detail: [
        {
          type: 'value_error',
          loc: ['body', 'mis_config', 'account_url'],
          msg: 'Value error, must start with https://',
          input: 'http://dm.example.invalid',
        },
      ],
    };
    vi.mocked(updateMISSettings).mockRejectedValue(new ApiError(422, detailText(body) ?? 'Request failed'));
    renderPage();
    await pressSave();

    expect(
      await screen.findByText('Failed to save settings: account_url: must start with https://'),
    ).toBeInTheDocument();
  });

  it('prints the detail as text, never as HTML', async () => {
    const markup = '<img src=x onerror="alert(1)"> Nothing was saved.';
    vi.mocked(updateMISSettings).mockRejectedValue(new ApiError(422, markup));
    renderPage();
    await pressSave();

    const banner = await screen.findByText(`Failed to save settings: ${markup}`);
    expect(banner.querySelector('img')).toBeNull();
  });

  it('keeps the plain message for a failure that is not a refusal', async () => {
    vi.mocked(updateMISSettings).mockRejectedValue(new ApiError(500, 'Request failed'));
    renderPage();
    await pressSave();

    expect(await screen.findByText('Failed to save settings')).toBeInTheDocument();
  });
});
