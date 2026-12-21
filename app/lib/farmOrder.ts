// Per-user dashboard farm ordering (user_farm_prefs). Pure functions so the
// ordering rules can be unit-tested without React or Supabase.

export type FarmPref = {
  farm_id: string;
  is_favourite: boolean | null;
  sort_order: number | null;
};

export type FarmOrder = { favourites: string[]; others: string[] };

export type FarmPrefRow = {
  user_id: string;
  farm_id: string;
  is_favourite: boolean;
  sort_order: number;
  updated_at: string;
};

/**
 * Splits farms into favourites and the rest.
 * Within each group: farms with a saved sort_order first (ascending), then
 * farms with no saved order (e.g. added after the user last reordered) in
 * the dashboard's default order — so new farms land at the end of their
 * group without disturbing the saved order.
 */
export function orderFarmIds(defaultOrderIds: string[], prefs: FarmPref[]): FarmOrder {
  const prefById = new Map(prefs.map((p) => [p.farm_id, p]));
  const defaultIndex = new Map(defaultOrderIds.map((id, i) => [id, i]));

  const sortGroup = (ids: string[]) =>
    [...ids].sort((a, b) => {
      const sa = prefById.get(a)?.sort_order;
      const sb = prefById.get(b)?.sort_order;
      const hasA = sa !== null && sa !== undefined;
      const hasB = sb !== null && sb !== undefined;
      if (hasA && hasB && sa !== sb) return sa - sb;
      if (hasA !== hasB) return hasA ? -1 : 1;
      return (defaultIndex.get(a) ?? 0) - (defaultIndex.get(b) ?? 0);
    });

  const favourites = defaultOrderIds.filter((id) => prefById.get(id)?.is_favourite === true);
  const others = defaultOrderIds.filter((id) => prefById.get(id)?.is_favourite !== true);
  return { favourites: sortGroup(favourites), others: sortGroup(others) };
}

/** Moves a farm between groups: a new favourite goes to the end of the favourites, an un-favourited farm to the top of the rest. */
export function toggleFavourite(order: FarmOrder, farmId: string): FarmOrder {
  if (order.favourites.includes(farmId)) {
    return { favourites: order.favourites.filter((id) => id !== farmId), others: [farmId, ...order.others] };
  }
  return { favourites: [...order.favourites, farmId], others: order.others.filter((id) => id !== farmId) };
}

/** One row per farm for a single upsert; sort_order is the index within its group. */
export function buildPrefRows(userId: string, order: FarmOrder, now: Date = new Date()): FarmPrefRow[] {
  const updated_at = now.toISOString();
  return [
    ...order.favourites.map((farm_id, i) => ({ user_id: userId, farm_id, is_favourite: true, sort_order: i, updated_at })),
    ...order.others.map((farm_id, i) => ({ user_id: userId, farm_id, is_favourite: false, sort_order: i, updated_at })),
  ];
}

/**
 * Used when farms are refetched while an order change is still waiting to be
 * saved: keeps the user's current (unsaved) order instead of snapping back to
 * the database order, drops farms that no longer exist, and places farms the
 * current order doesn't know yet according to their saved prefs.
 */
export function reconcileOrder(current: FarmOrder, defaultOrderIds: string[], prefs: FarmPref[]): FarmOrder {
  const present = new Set(defaultOrderIds);
  const favourites = current.favourites.filter((id) => present.has(id));
  const others = current.others.filter((id) => present.has(id));
  const known = new Set([...favourites, ...others]);
  const fresh = orderFarmIds(defaultOrderIds.filter((id) => !known.has(id)), prefs);
  return { favourites: [...favourites, ...fresh.favourites], others: [...others, ...fresh.others] };
}
