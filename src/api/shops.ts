import { apiRequest } from './client';
import type { MyShop } from '../types/auth';

/** GET /auth/me/shops (ruling 3 Dec 2026): the shops the signed-in person
 * holds a role in, the session's own marked `current`. Switching is
 * `switchOrganization` in the client (POST /auth/refresh with the shop's id);
 * the server remembers the choice, so a reload stays in it. */
export async function listMyShops(): Promise<MyShop[]> {
  return apiRequest<MyShop[]>('/auth/me/shops');
}
