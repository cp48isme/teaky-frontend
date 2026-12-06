import { useEffect, useState } from 'react';
import { currentOrganizationId } from '../../lib/roles';

/** D7 (5 Dec 2026, Fable's demo-path read): two tabs signed in to different
 * shops. Each tab records the shop it was loaded into; when another tab moves
 * to a different shop, this tab says so and offers a reload, instead of
 * silently landing in whichever refreshed last. */
export const SHOP_KEY = 'teaky.tab.shop';

export function mismatchText(): string {
  return 'Another tab moved to a different shop. This tab still shows the shop it opened in; reload to follow the other tab, or keep working here.';
}

export default function ShopMismatchNotice({ storage = safeStorage(), win = typeof window === 'undefined' ? undefined : window }: { storage?: Storage | undefined; win?: Window | undefined } = {}) {
  const [mismatch, setMismatch] = useState(false);
  useEffect(() => {
    const mine = currentOrganizationId();
    if (mine) {
      try {
        storage?.setItem(SHOP_KEY, mine);
      } catch {
        /* storage refused: no notice, nothing breaks */
      }
    }
    if (!win) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== SHOP_KEY || !event.newValue) return;
      const here = currentOrganizationId();
      setMismatch(Boolean(here && event.newValue !== here));
    };
    win.addEventListener('storage', onStorage);
    return () => win.removeEventListener('storage', onStorage);
  }, [storage, win]);
  if (!mismatch) return null;
  return (
    <div role="alert" data-testid="shop-mismatch" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', padding: '10px 16px', background: 'var(--sg-warn-bg, #fef3c7)', color: 'var(--sg-warn, #92400e)', fontSize: 14 }}>
      <span>{mismatchText()}</span>
      <button type="button" data-testid="shop-mismatch-reload" onClick={() => win?.location.reload()} style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid currentColor', background: 'transparent', color: 'inherit', font: 'inherit', cursor: 'pointer' }}>
        Reload this tab
      </button>
    </div>
  );
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}
