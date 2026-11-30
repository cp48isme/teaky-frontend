import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

/** What `scripts/seed_screenshot_shop.py --out` wrote; the passwords live only there. */
export interface SeededShop {
  base: string;
  email: string;
  password: string;
  member_email: string;
  member_password: string;
  member_user_id: string;
  org_id: string;
  roles: string[];
  order_id: string;
  unit_id: string;
  batch_ids: string[];
  held_order_id: string;
  held_unit_id: string;
  withdraw_proposal_id: string;
  approve_proposal_id: string;
  approve_order_id: string;
  stocked_order_id: string;
  stocked_unit_id: string;
}

export function shop(): SeededShop {
  const path = process.env.E2E_CREDS;
  if (!path) throw new Error('E2E_CREDS names the seed credentials JSON (scripts/seed_screenshot_shop.py --out)');
  return JSON.parse(readFileSync(path, 'utf8')) as SeededShop;
}

/** Sign in through the form, as a person does; lands wherever the role lands. */
export async function signIn(page: Page, creds: SeededShop): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(creds.email);
  await page.getByLabel(/password/i).fill(creds.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
