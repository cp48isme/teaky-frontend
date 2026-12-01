import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { loadCurrentUser } from '../lib/currentUser';
import { currentRoles, isPlatformOperator, PRODUCTION_LANDING } from '../lib/roles';
import { PORTALS_ROOT } from '../lib/settingsPaths';
import type { MeResponse } from '../types/auth';

/** One shell, 4 of 5 (rev 49 item 1; ruling 30 Nov 2026 night): the Teaky
 * dashboard shell is the platform operator's (super_admin) alone. A shop role
 * that reaches one of its addresses is sent to the shop's home: Batches for a
 * shop with a floor, the Settings area with Portals first for a shop with
 * portals and no floor (RGI-shaped). The server's `home` from GET /auth/me
 * (#335 / fe #120) still says `/dashboard` for that shop — honoured as written;
 * this is the page behind the address, re-homed — so no backend change. */
export default function OperatorOnly({ children }: { children: ReactNode }) {
  if (isPlatformOperator(currentRoles())) return <>{children}</>;
  return <ShopHome />;
}

/** Where a shop role lands when it reaches the operator's shell. Nothing
 * renders until GET /auth/me has answered; an older server (no has_floor)
 * lands on the floor, as the role list would. */
export function ShopHome() {
  const [me, setMe] = useState<MeResponse | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    const pending = loadCurrentUser();
    if (pending === null) {
      setMe(null);
      return;
    }
    pending.then(
      (answer) => {
        if (!cancelled) setMe(answer);
      },
      () => {
        if (!cancelled) setMe(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  if (me === undefined) return null;
  return <Navigate to={shopHomePath(me)} replace />;
}

export function shopHomePath(me: MeResponse | null): string {
  return me?.has_floor === false ? PORTALS_ROOT : PRODUCTION_LANDING;
}
