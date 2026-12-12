import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { sessionKey } from '../api/client';
import { loadProductionShell } from '../hooks/useProductionShell';
import { useAuth } from './AuthContext';

/** The shop's IANA zone (ProductionShell.shop_timezone), the one place a
 * screen reads it. Null while loading, signed out, or refused: the screen then
 * shows only the server's finished words, never the browser's zone. */
const ShopTimezoneContext = createContext<string | null>(null);

export function ShopTimezoneProvider({ children }: { children: ReactNode }) {
  // Read under the auth state, so a sign-in, sign-out or switch re-reads it.
  const { authenticated } = useAuth();
  const key = authenticated ? sessionKey() : null;
  const [zone, setZone] = useState<string | null>(null);
  useEffect(() => {
    setZone(null);
    if (!key) return;
    let alive = true;
    // The shell's own cached read, so the shell and the zone share one fetch.
    loadProductionShell().then((shell) => {
      if (alive) setZone(shell?.shop_timezone ?? null);
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return <ShopTimezoneContext.Provider value={zone}>{children}</ShopTimezoneContext.Provider>;
}

/** The shop's zone, or null when none is known. */
export function useShopTimezone(): string | null {
  return useContext(ShopTimezoneContext);
}

/** For tests only: a fixed zone, without the shell's fetch. Nothing in src
 * outside tests uses it (shop-local dates, Fable's condition, 9 Dec 2026). */
export function ShopTimezoneForTests({ zone, children }: { zone: string; children: ReactNode }) {
  return <ShopTimezoneContext.Provider value={zone}>{children}</ShopTimezoneContext.Provider>;
}
