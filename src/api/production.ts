import { apiRequest, authenticatedFetch } from './client';
import { fetchFailureWords } from '../lib/fetchWords';
import type { BatchPage, ReadOnlyBatchPage } from '../types/batchPage';
import type { BatchSummary, MarkDoneResult, ReopenAfterDoneResult, ProductionSettings, PushOutPreview, PushOutResult, ScanResult, ScanUndoResult, SpecAssertion, SpecHistoryEntry, SpecLibraryRow, SpecSuggestion, StationHoldResult, StationScan, StationView, TagRules, TaylorPoolLine, TaylorPull, PlacePoolResult, ReturnToPoolResult,
  MarkPickedResult,
  StockedGoodsUnit,
  BarcodeResolution,
  LineArtFetchResult,
} from '../types/production';

export async function listBatches(): Promise<BatchSummary[]> {
  return apiRequest<BatchSummary[]>('/release-units');
}

/** The batch page's one read (overnight dispatch, 26 Nov 2026, item 1). */
export async function getBatchPage(unitId: string): Promise<BatchPage> {
  return apiRequest<BatchPage>(`/release-units/${unitId}/page`);
}

/** The batch page for a read-only sign-in (8 Dec 2026): no actions, no trail. */
export async function getReadOnlyBatchPage(unitId: string): Promise<ReadOnlyBatchPage> {
  return apiRequest<ReadOnlyBatchPage>(`/release-units/${unitId}/read-only-page`);
}

export async function getPushOutPreview(unitId: string): Promise<PushOutPreview> {
  return apiRequest<PushOutPreview>(`/release-units/${unitId}/push-preview`);
}

export async function pushOut(unitId: string): Promise<PushOutResult> {
  return apiRequest<PushOutResult>(`/release-units/${unitId}/push-out`, { method: 'POST' });
}

/** Clayton, 8 Dec 2026 (item 4 (a)): a person returns a line placed on a
 * note to the pool, with a reason (audited). The line leaves the batch and is
 * held again for what the note had cleared. */
export async function returnLineToPool(unitId: string, lineItemId: string, reason: string): Promise<ReturnToPoolResult> {
  return apiRequest<ReturnToPoolResult>(`/release-units/${unitId}/lines/${lineItemId}/return-to-pool`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

/** M11 (usability read, 5 Dec 2026): run the placer over the shop's waiting
 * lines now — the run a pull makes, for lines that can be placed already. */
export async function placeWaitingLines(): Promise<PlacePoolResult> {
  return apiRequest<PlacePoolResult>('/intake/taylor/place-pool', { method: 'POST' });
}

/** The shop's Taylor pulls, latest first. */
export async function listTaylorPulls(): Promise<TaylorPull[]> {
  return apiRequest<TaylorPull[]>('/intake/taylor/pulls');
}

export async function listTaylorPool(): Promise<TaylorPoolLine[]> {
  return apiRequest<TaylorPoolLine[]>('/intake/taylor/pool');
}

/** Andrew, 6 Nov 2026: a batch at 12 or fewer slots used becomes a half
 * batch (capacity 12, 125 sheets); the push still goes through the
 * confirmation, whose preview this returns. */
export async function markHalfBatch(unitId: string): Promise<PushOutPreview> {
  return apiRequest<PushOutPreview>(`/release-units/${unitId}/half-batch`, { method: 'POST' });
}

/** Mark done (D4; on the card since the walk of 20 Nov 2026): confirm false answers with the plan and writes nothing; confirm true skips the remaining route steps and marks the batch done. */
export async function markBatchDone(unitId: string, reason: string, confirm: boolean): Promise<MarkDoneResult> {
  return apiRequest<MarkDoneResult>(`/release-units/${unitId}/mark-done`, { method: 'POST', body: JSON.stringify({ reason, confirm }) });
}

/** Reopen after mark done (backend, 16 Dec 2026; printer admin only, a reason required): confirm false answers with each step and where it goes back to, and writes nothing; confirm true clears the mark and puts the steps back. Refused (409, the server's sentence) once any order on the batch has shipped. */
export async function reopenAfterDone(unitId: string, reason: string, confirm: boolean): Promise<ReopenAfterDoneResult> {
  return apiRequest<ReopenAfterDoneResult>(`/release-units/${unitId}/reopen-after-done`, { method: 'POST', body: JSON.stringify({ reason, confirm }) });
}

export async function listSpecLibrary(): Promise<SpecLibraryRow[]> {
  return apiRequest<SpecLibraryRow[]>('/spec-library');
}

export async function getSpecHistory(productKey: string): Promise<SpecHistoryEntry[]> {
  return apiRequest<SpecHistoryEntry[]>(`/spec-library/${encodeURIComponent(productKey)}/history`);
}

export async function getSpecSuggestion(productKey: string, context: { portalId?: string | null; description?: string } = {}): Promise<SpecSuggestion> {
  const params = new URLSearchParams();
  if (context.portalId) params.set('portal_id', context.portalId);
  if (context.description) params.set('description', context.description);
  const query = params.toString();
  return apiRequest<SpecSuggestion>(`/spec-library/${encodeURIComponent(productKey)}/suggest${query ? `?${query}` : ''}`);
}

export async function correctStock(productKey: string, value: string, note: string): Promise<SpecAssertion> {
  return apiRequest<SpecAssertion>(`/spec-library/${encodeURIComponent(productKey)}/assert`, {
    method: 'POST',
    body: JSON.stringify({ value, note }),
  });
}

export async function markNotBatched(productKey: string, note: string): Promise<SpecAssertion> {
  return apiRequest<SpecAssertion>(`/spec-library/${encodeURIComponent(productKey)}/not-batched`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
}

export async function getProductionSettings(): Promise<ProductionSettings> {
  return apiRequest<ProductionSettings>('/organizations/me/production-settings');
}

export async function updateProductionSettings(settings: ProductionSettings): Promise<ProductionSettings> {
  return apiRequest<ProductionSettings>('/organizations/me/production-settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

/** "fetch now" on Held: the manual pull (the switch stays off). It answers
 * at once with the run, which stays "running" until it ends. */
export async function pullTaylorNow(): Promise<TaylorPull> {
  return apiRequest<TaylorPull>('/intake/taylor/pull-now', { method: 'POST' });
}

/** "Fetch now" on one held Taylor line (fix C, 6 Dec 2026): one GET to that
 * line's art link, never a pull of the window. Refused with a sentence while
 * a pull runs, for a line with no art link, or one whose art is already in. */
export async function fetchTaylorLineArt(lineId: string): Promise<LineArtFetchResult> {
  return apiRequest<LineArtFetchResult>(`/intake/taylor/pool/${encodeURIComponent(lineId)}/fetch-art`, { method: 'POST' });
}

/** One Taylor run, read back by id until it reaches a final status. */
export async function getTaylorPull(pullId: string): Promise<TaylorPull> {
  return apiRequest<TaylorPull>(`/intake/taylor/pulls/${encodeURIComponent(pullId)}`);
}

/** A scanned barcode → what it names (rev 49, 30 Nov 2026: the ticket's
 * Code 128 encodes the eight-character scan code, not the id; the station
 * page resolves it here, then reads the station view by the unit id). */
export async function resolveBarcode(barcode: string): Promise<BarcodeResolution> {
  return apiRequest<BarcodeResolution>(`/production/floor/resolve?barcode=${encodeURIComponent(barcode)}`);
}

/** Day 5, Part B — the station view, by the production unit's id. */
export async function getStationView(unitId: string): Promise<StationView> {
  return apiRequest<StationView>(`/release-units/${encodeURIComponent(unitId)}/station`);
}

export async function listStationScans(station: string): Promise<StationScan[]> {
  const q = station ? `?station=${encodeURIComponent(station)}` : '';
  return apiRequest<StationScan[]>(`/production/floor/scans${q}`);
}

export async function scanArrived(unitId: string, position: number, scannedBy: string, station: string): Promise<ScanResult> {
  return apiRequest<ScanResult>(`/release-units/${unitId}/steps/${position}/arrived`, {
    method: 'POST',
    body: JSON.stringify({ scanned_by: scannedBy, station }),
  });
}

export async function scanDone(unitId: string, position: number, scannedBy: string, station: string): Promise<ScanResult> {
  return apiRequest<ScanResult>(`/release-units/${unitId}/steps/${position}/done`, {
    method: 'POST',
    body: JSON.stringify({ scanned_by: scannedBy, station }),
  });
}

/** Undo the last scan this person recorded at this station, within the
 * server's window (20 seconds since 4 Dec 2026, backend #363); refused with the reason otherwise. */
export async function undoScan(unitId: string, scannedBy: string, station: string): Promise<ScanUndoResult> {
  return apiRequest<ScanUndoResult>(`/release-units/${unitId}/scans/undo`, {
    method: 'POST',
    body: JSON.stringify({ scanned_by: scannedBy, station }),
  });
}

export async function holdFromStation(unitId: string, position: number, scannedBy: string, station: string, note: string): Promise<StationHoldResult> {
  return apiRequest<StationHoldResult>(`/release-units/${unitId}/steps/${position}/hold`, {
    method: 'POST',
    body: JSON.stringify({ scanned_by: scannedBy, station, note }),
  });
}

/** The customer → tags rules (t08, 19 Nov 2026), read and written whole under production settings. */
export async function getTagRules(): Promise<TagRules> {
  return apiRequest<TagRules>('/organizations/me/tag-rules');
}

export async function updateTagRules(rules: TagRules): Promise<TagRules> {
  return apiRequest<TagRules>('/organizations/me/tag-rules', { method: 'PUT', body: JSON.stringify(rules) });
}

/** The shop's press-run configuration (staff, production:rules); the stock rulings screen reads the Docket item-code keys as the stock list. */
export async function getPressRunConfig(): Promise<{ docket_item_codes?: Record<string, string> }> {
  return apiRequest<{ docket_item_codes?: Record<string, string> }>('/organizations/me/press-run-config');
}

/** The three the carrier cannot ship without (rev 48 walk, 30 Nov 2026, item
 * 8): the press-run configuration's `shipping_csv.ups_account`,
 * `.billing_option` and `.service_type`. Blank, the stocked-goods Mark picked
 * refuses with "the shipping row cannot be written". */
export type ShippingDefaults = { ups_account: string; billing_option: string; service_type: string };

/** The shop's whole press-run configuration as the server holds it. Only the
 * keys this page edits are typed; everything else is carried back untouched. */
export type PressRunConfigFull = Record<string, unknown> & {
  shipping_csv?: Partial<ShippingDefaults> & Record<string, unknown>;
};

export type PressRunConfigSeedResult = { dry_run: boolean; changed_keys: string[]; written: boolean };

export async function getPressRunConfigFull(): Promise<PressRunConfigFull> {
  return apiRequest<PressRunConfigFull>('/organizations/me/press-run-config');
}

/** The seed route (ruling 11 Nov 2026) REPLACES the shop's configuration with
 * the one handed in, so a caller sends back the whole configuration it read,
 * patched — never a fragment. `dry_run` false writes; the answer names the
 * top-level keys that changed. */
export async function seedPressRunConfig(config: PressRunConfigFull, dryRun = false): Promise<PressRunConfigSeedResult> {
  return apiRequest<PressRunConfigSeedResult>('/organizations/me/press-run-config', {
    method: 'PUT',
    body: JSON.stringify({ config, dry_run: dryRun }),
  });
}

/** The configuration with the three shipping defaults set and every other key
 * — prefixes, item codes, the rest of `shipping_csv` — as it was. */
export function withShippingDefaults(config: PressRunConfigFull, defaults: ShippingDefaults): PressRunConfigFull {
  return {
    ...config,
    shipping_csv: {
      ...(config.shipping_csv ?? {}),
      ups_account: defaults.ups_account.trim(),
      billing_option: defaults.billing_option.trim(),
      service_type: defaults.service_type.trim(),
    },
  };
}

/** Stocked goods (dispatch 23 Nov 2026, item 1). */
export async function listStockedGoodsUnits(): Promise<StockedGoodsUnit[]> {
  return apiRequest<StockedGoodsUnit[]>('/stocked-goods/units');
}

export async function markPicked(unitId: string, confirm: boolean): Promise<MarkPickedResult> {
  return apiRequest<MarkPickedResult>(`/stocked-goods/units/${unitId}/mark-picked`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm }),
  });
}

/** The batch's job ticket (PDF) opened in a new tab: fetched with the
 * session's token (a plain link would carry none). */
export async function openJobTicket(unitId: string, win: Pick<Window, 'open' | 'location'> = window): Promise<void> {
  // D7 (5 Dec 2026): Safari blocks a tab opened after a network wait, so the
  // tab opens now, inside the tap, and the ticket loads into it when it
  // arrives. If no tab can open, the ticket opens in this one.
  const tab = win.open('', '_blank');
  // Floor walk 4 Dec 2026 (F13): through the client, so an ended access
  // token is refreshed and retried like every other request.
  let response: Response;
  try {
    response = await authenticatedFetch(`/release-units/${unitId}/ticket`);
  } catch (e) {
    tab?.close();
    throw e;
  }
  if (!response.ok) {
    tab?.close();
    throw new Error(fetchFailureWords('the job ticket', response.status));
  }
  const url = URL.createObjectURL(await response.blob());
  if (tab) {
    tab.opener = null;
    tab.location.href = url;
  } else {
    win.location.href = url;
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The unit's shipping row as the ALLORDER CSV: fetched with the session's
 * token (a plain link would carry none) and handed to the browser as a file. */
export async function downloadShippingCsv(unitId: string, filename: string): Promise<void> {
  const response = await authenticatedFetch(`/stocked-goods/units/${unitId}/shipping-csv`);
  if (!response.ok) throw new Error(fetchFailureWords('the shipping row', response.status));
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

