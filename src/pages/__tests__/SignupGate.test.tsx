import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LandingPage from '../LandingPage';
import LoginPage from '../LoginPage';
import { resetSignupAvailability } from '../../hooks/useSignupAvailability';

/** The signup gate (t04, 18 Nov 2026): the root page and /login share one
 * sign-in form with the same "Forgot your password?" link; every "Create a
 * free account" offer is shown only when the server says public sign-up is
 * on, and never before it has said so. The landing page offers none at all
 * while sign-up is closed (fe #130, word 28 Nov 2026). */

let enabled = false;
const getSignupAvailability = vi.fn(() => Promise.resolve({ public_signup_enabled: enabled }));
vi.mock('../../api/auth', () => ({ getSignupAvailability: () => getSignupAvailability() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ login: vi.fn() }) }));
vi.mock('../../hooks/usePostLoginRedirect', () => ({ usePostLoginRedirect: () => vi.fn() }));
vi.mock('../../api/client', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api/client')>()), isAuthenticated: () => false }));

function mount(path: string, page: 'landing' | 'login') {
  return render(
    <MemoryRouter initialEntries={[path]}>{page === 'landing' ? <LandingPage /> : <LoginPage />}</MemoryRouter>,
  );
}

const offers = () => [
  ...screen.queryAllByRole('link', { name: /Create a free account/ }),
  ...screen.queryAllByRole('button', { name: /Start Free|Get Started Free/ }),
];

beforeEach(() => {
  resetSignupAvailability();
  getSignupAvailability.mockClear();
});

describe('the signup gate', () => {
  // Ruling 26 Nov 2026 item 10(b), bead hasx (word given 26 Nov afternoon, item 5):
  // the landing card is gone, so the gate's "off" behaviour is /login's; the
  // root page offers no sign-up and links to /login.
  it('off: /login keeps the sign-in form and forgot-password link; the root page offers no sign-up and links to /login', async () => {
    enabled = false;
    const landing = mount('/', 'landing');
    await new Promise((r) => setTimeout(r, 0));
    expect(getSignupAvailability).not.toHaveBeenCalled(); // the page asks nothing: it has no door to gate (fe #130)
    expect(screen.queryByTestId('sign-in-form')).toBeNull();
    const signInLinks = screen.getAllByRole('link', { name: /^sign in$/i });
    expect(signInLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of signInLinks) expect(link).toHaveAttribute('href', '/login');
    expect(offers()).toEqual([]);
    landing.unmount();

    resetSignupAvailability();
    getSignupAvailability.mockClear();
    mount('/login', 'login');
    await waitFor(() => expect(getSignupAvailability).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByTestId('sign-in-form')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute('href', '/forgot-password');
    expect(offers()).toEqual([]);
  });

  it('off: /login has the same form and link and no offer', async () => {
    enabled = false;
    mount('/login', 'login');
    await waitFor(() => expect(getSignupAvailability).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByTestId('sign-in-form')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute('href', '/forgot-password');
    expect(offers()).toEqual([]);
  });

  // fe #130 (word 28 Nov 2026): the landing page offers no sign-up door whatever
  // the server says — Sign in and Request access only; the gate's "on" offers
  // are /login's alone.
  it('on: the landing page still offers no sign-up, only Sign in and Request access; /login shows the offers once the server has said so', async () => {
    enabled = true;
    const landing = mount('/', 'landing');
    await new Promise((r) => setTimeout(r, 0));
    expect(getSignupAvailability).not.toHaveBeenCalled();
    expect(offers()).toEqual([]);
    expect(screen.queryAllByRole('link', { name: /Create a free account/ })).toEqual([]);
    const access = screen.getAllByRole('link', { name: 'Request access' });
    expect(access.length).toBeGreaterThanOrEqual(2);
    for (const link of access) expect(link).toHaveAttribute('href', '/contact');
    for (const link of screen.getAllByRole('link', { name: /^sign in$/i })) expect(link).toHaveAttribute('href', '/login');
    landing.unmount();
    resetSignupAvailability();
    mount('/login', 'login');
    // /login alone: one offer (the old count of 2 included the landing page's own, which is gone).
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Create a free account' }).length).toBe(1));
  });

  it('the forgot link carries the typed email and the next on /login', async () => {
    enabled = false;
    mount('/login?next=%2Fproduction%2Fbatches', 'login');
    const { default: userEvent } = await import('@testing-library/user-event');
    await userEvent.type(screen.getByLabelText('Email'), 'me@shop.example');
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute('href', '/forgot-password?email=me%40shop.example&next=%2Fproduction%2Fbatches');
  });
});
