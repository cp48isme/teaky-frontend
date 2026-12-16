import { useEffect, useState } from 'react';
import { getOrderCosts } from '../../api/orderCosts';
import { getPressRunConfigFull } from '../../api/production';
import { priceChangeBlocked } from '../../lib/priceChange';
import type { Order } from '../../types/order';

/** What the staff lines need to offer "Change price" (16 Dec 2026): whether
 * the shop allows price overrides (press_run_config.price_override_enabled,
 * absent = on; Clayton 09:53) and, when the order's prices can't change
 * (shipped, invoice month set), the reason. Read once per order, only for a
 * role that may change prices. ``ready`` false: not known yet, the control
 * waits. A read that fails leaves the control offered: the server refuses. */
export interface PriceChangeGate {
  ready: boolean;
  enabled: boolean;
  blocked: string | null;
}

export function usePriceChangeGate(order: Pick<Order, 'id' | 'order_number' | 'status' | 'shipped_at'>, active: boolean): PriceChangeGate {
  const [gate, setGate] = useState<PriceChangeGate>({ ready: false, enabled: true, blocked: null });
  const { id, order_number, status, shipped_at } = order;
  useEffect(() => {
    if (!active) return;
    let live = true;
    Promise.all([
      getPressRunConfigFull().catch(() => null),
      getOrderCosts(id).catch(() => null),
    ]).then(([config, costs]) => {
      if (!live) return;
      setGate({
        ready: true,
        enabled: config?.price_override_enabled !== false,
        blocked: priceChangeBlocked({ order_number, status, shipped_at }, costs?.invoice_month ?? null),
      });
    });
    return () => {
      live = false;
    };
  }, [active, id, order_number, status, shipped_at]);
  return gate;
}
