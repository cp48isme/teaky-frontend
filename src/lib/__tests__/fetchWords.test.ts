import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchFailureWords } from '../fetchWords';
import { openJobTicket } from '../../api/production';
import { clearSession, setSession } from '../../api/client';

/** F13 (floor walk 4 Dec 2026): a failed ticket fetch says why and what to
 * do, never a bare status; an ended token is refreshed and retried first. */

describe('fetch failures in words', () => {
  it('names why and what to do for each status, never a bare code', () => {
    expect(fetchFailureWords('the job ticket', 401)).toBe('Your sign-in has ended, so the job ticket could not be opened. Sign in again, then try once more.');
    expect(fetchFailureWords('the job ticket', 403)).toMatch(/^Your sign-in can't open the job ticket: .*Switch to the shop it belongs to, or ask a shop admin\.$/);
    expect(fetchFailureWords('the job ticket', 404)).toBe("The job ticket isn't made for this batch yet, or it belongs to a shop you're not signed in to.");
    expect(fetchFailureWords('the job ticket', 503)).toMatch(/^The server could not make the job ticket just now\./);
    for (const status of [401, 403, 404, 503]) expect(fetchFailureWords('the job ticket', status)).not.toMatch(/\(\d{3}\)/);
  });
});

describe('openJobTicket', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearSession();
  });

  it('refreshes an ended token and retries before giving up', async () => {
    setSession({ access_token: 'h.e30.old', token_type: 'bearer', expires_in: 900 });
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(url);
      if (url.endsWith('/auth/refresh')) return new Response(JSON.stringify({ access_token: 'h.e30.new', token_type: 'bearer', expires_in: 900 }), { status: 200 });
      if (calls.filter((c) => c.endsWith('/ticket')).length === 1) return new Response('', { status: 401 });
      return new Response('', { status: 403 });
    }));
    await expect(openJobTicket('u-101')).rejects.toThrow(/^Your sign-in can't open the job ticket/);
    expect(calls).toEqual(['/api/release-units/u-101/ticket', '/api/auth/refresh', '/api/release-units/u-101/ticket']);
  });
});
