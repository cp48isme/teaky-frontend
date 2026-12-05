import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { logout as apiLogout } from '../../api/auth';
import { sessionKey } from '../../api/client';
import { switchToShop } from '../layout/AccountMenu';
import { useOptionalAuth } from '../../contexts/AuthContext';
import { useMyShops } from '../../hooks/useMyShops';
import { loadCurrentUser } from '../../lib/currentUser';
import { signedInIdentity } from '../../lib/identity';
import { NO_FLOOR_ROLE } from '../../lib/productionAccess';
import { forgetSessionCaches } from '../../lib/sessionCaches';

/** No dead ends for the wrong shop (walk 4 Dec 2026, F12): when the signed-in
 * person's session cannot read what a page or link belongs to, one sentence
 * says who they are signed in as and why, with the two ways on — Switch shop
 * (only when they hold another) and Sign out — instead of an empty list, a
 * raw refusal or another shop's page. `not-member`: the thing is not in the
 * session's shop (a link from another shop); `no-role`: the session's shop
 * does not give them the floor role. */
export default function ShopRefusal({ kind, what = 'page' }: { kind: 'not-member' | 'no-role'; what?: string }) {
  const auth = useOptionalAuth();
  const navigate = useNavigate();
  const shops = useMyShops(sessionKey());
  const current = shops.find((shop) => shop.current) ?? null;
  const others = shops.filter((shop) => !shop.current);
  const [email, setEmail] = useState<string | null>(signedInIdentity().email);
  useEffect(() => {
    let alive = true;
    loadCurrentUser()?.then(
      (me) => {
        if (alive) setEmail(me.email);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);
  const who = email ?? 'this account';
  const sentence =
    kind === 'not-member'
      ? `You're signed in as ${who}, which isn't a member of the shop this ${what} belongs to${current ? ` (you are in ${current.name})` : ''}.`
      : `You're signed in as ${who}${current ? ` in ${current.name}` : ''}, which doesn't give you the floor role there.`;

  const signOut = async () => {
    await (auth ? auth.logout() : apiLogout());
    forgetSessionCaches();
    navigate('/login');
  };

  return (
    <div role="status" data-testid="shop-refusal" data-kind={kind} style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 15 }}>
      <span data-testid="shop-refusal-sentence">{sentence}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {others.map((shop) => (
          <button key={shop.organization_id} type="button" onClick={() => void switchToShop(shop.organization_id)} data-testid="shop-refusal-switch" style={btn}>
            Switch shop: {shop.name}
          </button>
        ))}
        <button type="button" onClick={() => void signOut()} data-testid="shop-refusal-sign-out" style={btn}>
          Sign out
        </button>
      </div>
    </div>
  );
}

/** The floor role refusal (walk of 19 Nov 2026), now with the way on (F12):
 * the one line, then who is signed in where, Switch shop and Sign out.
 * `actions` off where a page already shows them (a panel inside a page). */
export function NoFloorRole({ actions = true, color = 'var(--sg-muted)' }: { actions?: boolean; color?: string }) {
  return (
    <>
      <div role="status" style={{ color }} data-testid="no-floor-role">{NO_FLOOR_ROLE}</div>
      {actions ? <ShopRefusal kind="no-role" /> : null}
    </>
  );
}

const btn: React.CSSProperties = { padding: '8px 12px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)', font: 'inherit', minHeight: 44, cursor: 'pointer' };
