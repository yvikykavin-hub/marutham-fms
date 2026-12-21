// Saved-buyer suggestions for income forms. Pure helpers + an in-memory cache.
// The Supabase client is passed in (no import here) so the matching logic is
// unit-testable on its own.

export type Buyer = { name: string; contact: string | null; lastUsed: string };
export type BuyerRow = { name: string | null; contact?: string | null; date?: string | null };

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * One entry per name (case/space-insensitive), most recently used first.
 * The display name is the most recent spelling; contact is the latest
 * NON-EMPTY contact seen for that name.
 */
export function dedupeBuyers(rows: BuyerRow[]): Buyer[] {
  const sorted = rows
    .filter((r) => r.name && r.name.trim())
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.i - b.i);
  const map = new Map<string, Buyer>();
  for (const r of sorted) {
    const key = norm(r.name!);
    const contact = r.contact?.trim() || null;
    const existing = map.get(key);
    if (!existing) map.set(key, { name: r.name!.trim().replace(/\s+/g, " "), contact, lastUsed: r.date ?? "" });
    else if (!existing.contact && contact) existing.contact = contact;
  }
  return [...map.values()];
}

/** Prefix matches first, then "contains" matches; recency order kept within each. */
export function matchBuyers(buyers: Buyer[], query: string, max = 6): Buyer[] {
  const q = norm(query);
  if (!q) return [];
  const prefix = buyers.filter((b) => norm(b.name).startsWith(q));
  const contains = buyers.filter((b) => !norm(b.name).startsWith(q) && norm(b.name).includes(q));
  return [...prefix, ...contains].slice(0, max);
}

export function findBuyer(buyers: Buyer[], name: string): Buyer | undefined {
  const q = norm(name);
  return q ? buyers.find((b) => norm(b.name) === q) : undefined;
}

// ── cache ──
type QueryResult = { data: Record<string, unknown>[] | null; error: { message: string } | null };
type SelectBuilder = PromiseLike<QueryResult> & {
  not: (col: string, op: string, val: null) => SelectBuilder;
  order: (col: string, opts: { ascending: boolean }) => SelectBuilder;
  limit: (n: number) => SelectBuilder;
};
export type BuyerSourceClient = { from: (table: string) => { select: (cols: string) => SelectBuilder } };

const SOURCES: { table: string; contact: string | null; date: string }[] = [
  { table: "income_records", contact: "buyer_contact", date: "income_date" },
  { table: "groundnut_income", contact: "buyer_contact", date: "harvest_date" },
  { table: "goat_income", contact: null, date: "sale_date" },
  { table: "hen_income", contact: null, date: "sale_date" },
];

let cache: Promise<Buyer[]> | null = null;

/** Fetched once and shared by every form until invalidated. */
export function loadBuyers(client: BuyerSourceClient): Promise<Buyer[]> {
  if (!cache) {
    cache = Promise.all(
      SOURCES.map(async (src) => {
        const cols = ["buyer_name", src.contact, src.date].filter(Boolean).join(", ");
        const { data, error } = await client
          .from(src.table)
          .select(cols)
          .not("buyer_name", "is", null)
          .order(src.date, { ascending: false })
          .limit(1000);
        if (error) {
          console.error(`Loading buyers from ${src.table} failed:`, error.message);
          return [];
        }
        return (data ?? []).map((r) => ({
          name: (r.buyer_name as string | null) ?? null,
          contact: src.contact ? ((r[src.contact] as string | null) ?? null) : null,
          date: (r[src.date] as string | null) ?? null,
        }));
      })
    ).then((lists) => dedupeBuyers(lists.flat()));
    cache.catch(() => {
      cache = null;
    });
  }
  return cache;
}

/** Call after a successful income save so the new buyer shows up next time. */
export function invalidateBuyerCache() {
  cache = null;
}
