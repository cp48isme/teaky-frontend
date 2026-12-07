import { apiRequest } from './client';
import type {
  Portal,
  CreatePortalRequest,
  UpdatePortalRequest,
  PublicPortalResponse,
  DuplicatePortalRequest,
  DuplicatePortalBatchRequest,
  DuplicatePortalBatchResponse,
} from '../types/portal';
import type { Product } from '../types/product';
import type { Invitation } from '../types/team';

export async function createPortal(
  data: CreatePortalRequest,
): Promise<Portal> {
  return apiRequest<Portal>('/portals', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function listPortals(): Promise<Portal[]> {
  return apiRequest<Portal[]>('/portals');
}

export async function getPortal(portalId: string): Promise<Portal> {
  return apiRequest<Portal>(`/portals/${portalId}`);
}

export async function updatePortal(
  portalId: string,
  data: UpdatePortalRequest,
): Promise<Portal> {
  return apiRequest<Portal>(`/portals/${portalId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function publishPortal(portalId: string): Promise<Portal> {
  return apiRequest<Portal>(`/portals/${portalId}/publish`, {
    method: 'POST',
  });
}

export async function checkSlugAvailable(
  slug: string,
): Promise<{ available: boolean }> {
  return apiRequest<{ available: boolean }>(
    `/portals/check-slug/${slug}`,
  );
}

export interface BrandData {
  logo_url?: string | null;
  colors?: string[];
  industry?: string | null;
  description?: string | null;
}

export interface BrandAssetsFound {
  logo: boolean;
  colors: string[];
  industry: string | null;
}

export interface StoreCreationResult {
  portal_id: string;
  portal_url: string;
  portal_name: string;
  products_created: number;
  categories_created: string[];
  brand_assets_found: BrandAssetsFound;
  capability_gaps: string[];
  playbook_applied: string | null;
  warnings: string[];
  agent_summary: string;
}

export async function createPortalFromDescription(
  description: string,
  brandData?: BrandData,
): Promise<StoreCreationResult> {
  return apiRequest<StoreCreationResult>('/portals/create-from-description', {
    method: 'POST',
    body: JSON.stringify({ description, brand_data: brandData }),
  });
}

export async function getPublicPortal(
  slug: string,
): Promise<PublicPortalResponse> {
  return apiRequest<PublicPortalResponse>(`/p/${slug}`);
}

export async function getPublicProducts(
  slug: string,
): Promise<Product[]> {
  return apiRequest<Product[]>(`/p/${slug}/products`);
}

export async function getPublicProduct(
  slug: string,
  productId: string,
): Promise<Product> {
  return apiRequest<Product>(`/p/${slug}/products/${productId}`);
}

export async function invitePortalUser(
  portalId: string,
  email: string,
  role = 'end_user',
): Promise<Invitation> {
  return apiRequest<Invitation>(`/portals/${portalId}/invitations`, {
    method: 'POST',
    body: JSON.stringify({ email, role }),
  });
}

export async function listPortalInvitations(
  portalId: string,
): Promise<Invitation[]> {
  return apiRequest<Invitation[]>(`/portals/${portalId}/invitations`);
}

export async function duplicatePortal(
  templateId: string,
  request: DuplicatePortalRequest,
): Promise<Portal> {
  return apiRequest<Portal>(`/portals/${templateId}/duplicate`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export async function duplicatePortalBatch(
  templateId: string,
  request: DuplicatePortalBatchRequest,
): Promise<DuplicatePortalBatchResponse> {
  return apiRequest<DuplicatePortalBatchResponse>(
    `/portals/${templateId}/duplicate-batch`,
    {
      method: 'POST',
      body: JSON.stringify(request),
    },
  );
}

/** O7 (backend #413): turn a portal's customer email on or off, by an
 * admin with a reason (3 characters or more); audited. */
export async function setPortalCustomerEmail(
  portalId: string,
  enabled: boolean,
  reason: string,
): Promise<Portal> {
  return apiRequest<Portal>(`/portals/${portalId}/customer-email`, {
    method: 'PUT',
    body: JSON.stringify({ enabled, reason }),
  });
}
