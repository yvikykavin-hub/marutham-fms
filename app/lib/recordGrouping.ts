// Pure helpers behind CollapsibleRecordList (unit-tested).

export type MonthGroup<T> = { key: string; count: number; total: number; items: T[] };

/** Newest first by date (YYYY-MM-DD…), ties keep their original order. */
export function sortByDateDesc<T>(records: T[], getDate: (r: T) => string): T[] {
  return records
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (getDate(b.r) || "").localeCompare(getDate(a.r) || "") || a.i - b.i)
    .map(({ r }) => r);
}

export function latestN<T>(records: T[], getDate: (r: T) => string, n = 5): T[] {
  return sortByDateDesc(records, getDate).slice(0, n);
}

/** Groups newest-first into calendar months ("YYYY-MM"), with count and amount total. */
export function groupByMonth<T>(records: T[], getDate: (r: T) => string, getAmount: (r: T) => number): MonthGroup<T>[] {
  const groups: MonthGroup<T>[] = [];
  const byKey = new Map<string, MonthGroup<T>>();
  for (const r of sortByDateDesc(records, getDate)) {
    const key = (getDate(r) || "").slice(0, 7) || "unknown";
    let g = byKey.get(key);
    if (!g) {
      g = { key, count: 0, total: 0, items: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    g.count += 1;
    g.total += Number(getAmount(r)) || 0;
    g.items.push(r);
  }
  return groups;
}

/** Case-insensitive "contains" filter over whatever text a row exposes. */
export function filterRecords<T>(records: T[], query: string, getText: (r: T) => string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return records;
  return records.filter((r) => getText(r).toLowerCase().includes(q));
}

/** "Dec 2026" / Tamil month name for a "YYYY-MM" key. */
export function monthLabel(key: string, lang: "en" | "ta"): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(lang === "ta" ? "ta-IN" : "en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Current month key in India time. */
export function currentMonthKey(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
}
