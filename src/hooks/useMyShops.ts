import { useEffect, useState } from 'react';
import { listMyShops } from '../api/shops';
import { getAccessToken } from '../api/client';
import type { MyShop } from '../types/auth';

/** The signed-in person's shops (ruling 3 Dec 2026), read when the session
 * becomes ready or changes. Empty while loading, when not signed in, or when
 * the read fails — the chrome then shows no shop name rather than a wrong one. */
export function useMyShops(sessionKey: unknown): MyShop[] {
  const [shops, setShops] = useState<MyShop[]>([]);
  useEffect(() => {
    if (getAccessToken() === null) return;
    let alive = true;
    listMyShops().then(
      (answer) => {
        if (alive) setShops(answer);
      },
      () => {
        // Nothing shown; nothing else to do.
      },
    );
    return () => {
      alive = false;
    };
  }, [sessionKey]);
  return shops;
}
