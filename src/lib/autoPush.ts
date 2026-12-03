import {
  isDMConfig,
  isPrintavoConfig,
  isShopVOXConfig,
  type MISSettings,
} from '../types/mis';

// The "push orders automatically" toggle when the provider dropdown changes
// (Guardian 3 Dec 2026: OFF unless a person turns it on). Switching back to
// the provider that was loaded restores its saved value; every other choice
// starts OFF, matching the backend's default for an unset switch.
export function resolveAutoPushForProvider(
  newProvider: string,
  settings: MISSettings | null,
): boolean {
  if (
    settings === null ||
    settings.mis_config === null ||
    newProvider !== settings.mis_provider
  ) {
    return false;
  }
  const cfg = settings.mis_config;
  if (isDMConfig(cfg) || isPrintavoConfig(cfg) || isShopVOXConfig(cfg)) {
    return cfg.auto_push_on_approval;
  }
  return false;
}
