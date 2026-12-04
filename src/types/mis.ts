export interface DMConfig {
  account_url: string;
  api_key?: string | null;
  webhook_secret?: string | null;
  queue_mapping: Record<string, string>;
  auto_push_on_approval: boolean;
}

export interface PrintavoConfig {
  api_token: string;
  shop_email: string;
  auto_push_on_approval: boolean;
}

export interface ShopVOXConfig {
  api_url: string;
  api_key: string;
  app_id: string;
  auto_push_on_approval: boolean;
}

export interface GenericCSVConfig {
  notification_email: string;
  csv_format: string;
}

export interface GenericWebhookConfig {
  webhook_url: string;
  webhook_secret?: string | null;
}

export type MISConfig =
  | DMConfig
  | PrintavoConfig
  | ShopVOXConfig
  | GenericCSVConfig
  | GenericWebhookConfig;

export function isDMConfig(c: MISConfig): c is DMConfig {
  return 'account_url' in c;
}

export function isPrintavoConfig(c: MISConfig): c is PrintavoConfig {
  return 'api_token' in c;
}

export function isShopVOXConfig(c: MISConfig): c is ShopVOXConfig {
  return 'api_url' in c;
}

export function isGenericCSVConfig(c: MISConfig): c is GenericCSVConfig {
  return 'notification_email' in c;
}

export function isGenericWebhookConfig(c: MISConfig): c is GenericWebhookConfig {
  return 'webhook_url' in c;
}

// Whether auto_push_on_approval is stored (a save set it) or the default
// applies; null for a provider without the switch.
export type SettingSource = 'set' | 'default';

export interface MISSettings {
  mis_provider: string | null;
  mis_config: MISConfig | null;
  auto_push_on_approval_source: SettingSource | null;
}

// A save merges the fields sent into the stored config: fields left out stay
// as stored. A credential left out keeps the stored value.
export type MISConfigUpdate =
  | Partial<DMConfig>
  | Partial<PrintavoConfig>
  | Partial<ShopVOXConfig>
  | Partial<GenericCSVConfig>
  | Partial<GenericWebhookConfig>;

export interface UpdateMISSettingsRequest {
  mis_provider: string | null;
  mis_config: MISConfigUpdate | null;
  reason: string;
}

const SECRET_FIELDS = ['api_key', 'api_token', 'webhook_secret'] as const;

// The config to send: a credential that is blank is left out, so the stored
// value is kept. Only a value the person typed replaces it.
export function withoutBlankSecrets(config: MISConfig): MISConfigUpdate {
  const out: Record<string, unknown> = { ...config };
  for (const field of SECRET_FIELDS) {
    if (field in out && (out[field] === '' || out[field] === null)) {
      delete out[field];
    }
  }
  return out as MISConfigUpdate;
}

export interface TestConnectionResponse {
  connected: boolean;
  details: Record<string, unknown> | null;
}

export interface QueueMappingsResponse {
  queue_mapping: Record<string, string>;
}

export interface MISSyncLogEntry {
  id: string;
  organization_id: string;
  entity_type: string;
  entity_id: string;
  external_id: string | null;
  action: string;
  status: string;
  error_message: string | null;
  created_at: string;
}

export interface OrderSyncStatus {
  dm_order_id: string | null;
  last_sync_at: string | null;
  last_sync_status: string | null;
  error_message: string | null;
}

export interface ManualPushResponse {
  status: string;
  sync_log: MISSyncLogEntry | null;
}
