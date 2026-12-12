import { useEffect, useState } from 'react';
import { sessionKey } from '../api/client';
import { getProductionShell } from '../api/organizations';
import type { ProductionShell } from '../types/organization';

let cached: ProductionShell | null = null;
let cachedFor: string | null = null;
let inflight: Promise<ProductionShell | null> | null = null;
// Bumped on every reset and session change, so a retry still waiting for an
// earlier session never writes its answer into this one.
let generation = 0;

/** A failed read is tried again after each of these waits (dates PR 2, Fable's
 * condition, 13 Dec 2026): a failure is never kept as "no shell" for the
 * session, and the header and the shop's zone fill when a retry answers.
 * Capped at about half a minute; after that the next caller tries afresh. */
export const SHELL_RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 16000] as const;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readShell(forGeneration: number): Promise<ProductionShell | null> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await getProductionShell();
    } catch {
      const delay = SHELL_RETRY_DELAYS_MS[attempt];
      if (delay === undefined || generation !== forGeneration) return null;
      await wait(delay);
      if (generation !== forGeneration) return null;
    }
  }
}

/** The production shell's name and mark, fetched once per session (ruling 18
 * Nov 2026): never a constant for every shop. Null while loading or when every
 * try failed — the shell then shows no name and no mark rather than a wrong
 * one. A failure is not cached: the read is tried again (SHELL_RETRY_DELAYS_MS)
 * and the next caller after the cap starts a new read. */
export function loadProductionShell(): Promise<ProductionShell | null> {
  // Keyed by the current session (walk 4 Dec 2026, F11): a different sign-in
  // or shop never reads the last one's answer.
  const key = sessionKey();
  if (key !== cachedFor) {
    cached = null;
    inflight = null;
    cachedFor = key;
    generation += 1;
  }
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    const forGeneration = generation;
    inflight = readShell(forGeneration)
      .then((answer) => {
        if (generation === forGeneration) cached = answer;
        return answer;
      })
      .finally(() => {
        if (generation === forGeneration) inflight = null;
      });
  }
  return inflight;
}

/** Forget the cached shell (sign-out, organisation switch, tests). */
export function resetProductionShell(): void {
  cached = null;
  cachedFor = null;
  inflight = null;
  generation += 1;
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
