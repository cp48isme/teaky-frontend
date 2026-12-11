import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductionLayout from '../../../components/production/ProductionLayout';
import { resetProductionShell } from '../../../hooks/useProductionShell';
import type { ProductionShell } from '../../../types/organization';

/** Ruling 1 Dec 2026 (Guardian, item 3): at phone width (≤ 640 px) the
 * production side menu folds behind a Menu button — closed by default,
 * aria-expanded follows it, Escape closes it and gives focus back to the
 * button; wider than that the sidebar is as it was, with no button. */

const shop: ProductionShell = { organization_id: 'org-1', name: 'Single Source US', mark: { url: 'https://app.example/production/single-source-logo.png', alt: 'Single Source US', source: 'shop_profile' }, shop_timezone: 'America/Chicago' };
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: () => Promise.resolve(shop) }));
vi.mock('../../../api/proposals', () => ({ listProposals: () => Promise.resolve([]) }));

const realMatchMedia = window.matchMedia;

function viewport(width: number) {
  window.matchMedia = vi.fn((query: string) => {
    const max = Number(/max-width:\s*(\d+)px/.exec(query)?.[1] ?? Infinity);
    return {
      matches: width <= max,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
}

function mount() {
  return render(
    <MemoryRouter>
      <ProductionLayout readOnly={false}>
        <div>body</div>
      </ProductionLayout>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  resetProductionShell();
});

afterEach(() => {
  window.matchMedia = realMatchMedia;
});

describe('the production menu at phone width', () => {
  it('is closed at 390 px behind a Menu button, and the page body is there', async () => {
    viewport(390);
    mount();
    const button = await screen.findByTestId('production-menu-button');
    expect(button).toHaveTextContent('Menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-controls', 'production-menu');
    expect(document.getElementById('production-menu')).not.toBeVisible();
    expect(screen.getByText('body')).toBeVisible();
  });

  it('opens on a click with aria-expanded true, and closes on a second click', async () => {
    viewport(390);
    mount();
    const button = await screen.findByTestId('production-menu-button');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const menu = document.getElementById('production-menu')!;
    expect(menu).toBeVisible();
    expect(screen.getByRole('link', { name: 'Floor' })).toBeVisible();
    await waitFor(() => expect(screen.getByTestId('shell-name')).toHaveTextContent('Single Source US'));
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(menu).not.toBeVisible();
  });

  it('Escape closes the open menu and gives focus back to the button', async () => {
    viewport(390);
    mount();
    const button = await screen.findByTestId('production-menu-button');
    fireEvent.click(button);
    screen.getByRole('link', { name: 'Batches' }).focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById('production-menu')).not.toBeVisible();
    expect(button).toHaveFocus();
  });

  it('a link chosen in the open menu closes it', async () => {
    viewport(390);
    mount();
    const button = await screen.findByTestId('production-menu-button');
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('link', { name: 'Held' }));
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('is the button at exactly 640 px', async () => {
    viewport(640);
    mount();
    expect(await screen.findByTestId('production-menu-button')).toBeInTheDocument();
  });
});

describe('the production menu on a desktop', () => {
  it('at 1280 px the sidebar shows as before and there is no Menu button', async () => {
    viewport(1280);
    mount();
    await waitFor(() => expect(screen.getByTestId('shell-name')).toHaveTextContent('Single Source US'));
    expect(screen.queryByTestId('production-menu-button')).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Production' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Floor' })).toBeVisible();
  });

  it('at 641 px it is still the sidebar', async () => {
    viewport(641);
    mount();
    expect(await screen.findByRole('link', { name: 'Floor' })).toBeVisible();
    expect(screen.queryByTestId('production-menu-button')).toBeNull();
  });
});
