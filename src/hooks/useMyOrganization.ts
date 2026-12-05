import { useEffect, useState } from 'react';
import { sessionKey } from '../api/client';
import { getMyOrganization } from '../api/organizations';
import type { OrganizationMe } from '../types/organization';

let cached: OrganizationMe | null = null;
let cachedFor: string | null = null;
let inflight: Promise<OrganizationMe | null> | null = null;

/** Fetch the caller's organisation once per session; null while loading or
 * when the caller is not printer-side (the route is settings:view only). */
export function loadMyOrganization(): Promise<OrganizationMe | null> {
  // Keyed by the current session (walk 4 Dec 2026, F11): a different sign-in
  // or shop never reads the last one's answer.
  const key = sessionKey();
  if (key !== cachedFor) {
    cached = null;
    inflight = null;
    cachedFor = key;
  }
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    const forKey = key;
    inflight = getMyOrganization()
      .then((answer) => {
        if (cachedFor === forKey) cached = answer;
        return answer;
      })
      .catch(() => null)
      .finally(() => {
        if (cachedFor === forKey) inflight = null;
      });
  }
  return inflight;
}

/** Forget the cached organisation (sign-out, organisation switch, tests). */
export function resetMyOrganization(): void {
  cached = null;
  cachedFor = null;
  inflight = null;
}

export function useMyOrganization(): { organization: OrganizationMe | null; loaded: boolean } {
  const key = sessionKey();
  const fresh = cachedFor === key ? cached : null;
  const [organization, setOrganization] = useState<OrganizationMe | null>(fresh);
  const [loaded, setLoaded] = useState(fresh !== null);
  useEffect(() => {
    let alive = true;
    loadMyOrganization().then((org) => {
      if (!alive) return;
      setOrganization(org);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return { organization, loaded };
}
