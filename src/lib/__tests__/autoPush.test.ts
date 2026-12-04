import { describe, expect, it } from 'vitest';
import { resolveAutoPushForProvider } from '../autoPush';
import type { MISSettings } from '../../types/mis';

const savedDocketOn: MISSettings = {
  mis_provider: 'docketmanager',
  mis_config: {
    account_url: 'https://example.invalid',
    api_key: '********',
    webhook_secret: null,
    queue_mapping: {},
    auto_push_on_approval: true,
  },
  auto_push_on_approval_source: 'set',
};

describe('the automatic-push toggle when a provider is picked', () => {
  it('starts OFF for a shop with no integration saved', () => {
    expect(resolveAutoPushForProvider('docketmanager', null)).toBe(false);
    expect(
      resolveAutoPushForProvider('docketmanager', {
        mis_provider: null,
        mis_config: null,
        auto_push_on_approval_source: null,
      }),
    ).toBe(false);
  });

  it('starts OFF when a different provider is picked, even if the saved one was ON', () => {
    expect(resolveAutoPushForProvider('printavo', savedDocketOn)).toBe(false);
    expect(resolveAutoPushForProvider('shopvox', savedDocketOn)).toBe(false);
  });

  it("switching back to the saved provider restores the person's saved choice", () => {
    expect(resolveAutoPushForProvider('docketmanager', savedDocketOn)).toBe(true);
  });
});
