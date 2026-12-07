export type CustomerClassification = 'existing' | 'teaky_sold' | 'rgi_sold';

export interface BrandConfig {
  logo_url: string | null;
  favicon_url: string | null;
  primary_color: string | null;
  secondary_color: string | null;
  accent_color: string | null;
  banner_image_url: string | null;
  powered_by_teaky: boolean;
  /** Who a buyer contacts about an order (S85 item 11). */
  support_name?: string | null;
  support_email?: string | null;
  support_phone?: string | null;
}

export interface Portal {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  custom_domain: string | null;
  type: string;
  status: string;
  brand_config: BrandConfig | null;
  created_via: string;
  approval_workflow: string;
  require_po: boolean;
  self_registration: boolean;
  /** Clayton, 7 Dec 2026: off unless a person turns it on. Off: no order
   * confirmation and no proof-ready email to this portal's customers.
   * Absent from a backend older than #413 (read as off). */
  customer_email_enabled?: boolean;
  /** Set once (plan §5.3); the API refuses an in-place change. */
  customer_classification?: CustomerClassification | null;
  revenue_share_rate?: number | null;
  is_template: boolean;
  template_portal_id: string | null;
  duplication_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreatePortalRequest {
  name: string;
  slug: string;
  type?: string;
  brand_config?: BrandConfig;
  created_via?: string;
}

export interface UpdatePortalRequest {
  name?: string;
  slug?: string;
  custom_domain?: string | null;
  status?: string;
  brand_config?: BrandConfig;
  approval_workflow?: string;
  require_po?: boolean;
  self_registration?: boolean;
  customer_classification?: CustomerClassification;
  revenue_share_rate?: number;
  is_template?: boolean;
}

export interface PublicPortalResponse {
  name: string;
  slug: string;
  brand_config: BrandConfig | null;
  type: string;
  status: string;
  // S84: whether a PO number or reference is required at checkout (per portal).
  require_po?: boolean;
  // fga1: the shop's IANA timezone; the needed-by picker reads "today" in it.
  timezone: string;
}

export interface DuplicatePortalRequest {
  location_name: string;
  location_address?: string | null;
  custom_subdomain?: string | null;
}

export interface LocationRequest {
  location_name: string;
  location_address?: string | null;
  custom_subdomain?: string | null;
}

export interface DuplicatePortalBatchRequest {
  locations: LocationRequest[];
}

export interface DuplicatePortalBatchResponse {
  portals: Portal[];
  total_created: number;
}

/** Whether an act that would email a customer did (backend #413):
 * ``off_for_portal`` when the portal's customer email is off. */
export type CustomerEmailOutcome = 'emailed' | 'off_for_portal' | 'no_address' | 'send_failed' | 'channel_order';
