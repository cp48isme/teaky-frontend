import { useEffect, useState } from 'react';
import { sessionKey } from '../api/client';
import { getProductionShell } from '../api/organizations';
import type { ProductionShell } from '../types/organization';

let cached: ProductionShell | null = null;
let cachedFor: string | null = null;
let inflight: Promise<ProductionShell | null> | null = null;

/** The production shell's name and mark, fetched once per session (ruling 18
 * Nov 2026): never a constant for every shop. Null while loading or when the
 * read is refused — the shell then shows no name and no mark rather than a
 * wrong one. */
export function loadProductionShell(): Promise<ProductionShell | null> {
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
    inflight = getProductionShell()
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

/** Forget the cached shell (sign-out, organisation switch, tests). */
export function resetProductionShell(): void {
  cached = null;
  cachedFor = null;
  inflight = null;
}

export function useProductionShell(): ProductionShell | null {
  const key = sessionKey();
  const [shell, setShell] = useState<ProductionShell | null>(cachedFor === key ? cached : null);
  useEffect(() => {
    let alive = true;
    loadProductionShell().then((loaded) => {
      if (alive) setShell(loaded);
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return shell;
}
