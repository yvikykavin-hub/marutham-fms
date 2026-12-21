"use client";

import { useMemo, useState } from "react";
import { latestN, groupByMonth, filterRecords, monthLabel, currentMonthKey, sortByDateDesc } from "../lib/recordGrouping";

type Props<T> = {
  records: T[];
  lang: "en" | "ta";
  getId: (r: T) => string;
  getDate: (r: T) => string; // YYYY-MM-DD
  getAmount: (r: T) => number;
  /** Text matched by the search box (buyer/vendor, category, description, notes, date…). */
  getSearchText: (r: T) => string;
  renderRow: (r: T) => React.ReactNode;
  formatAmount: (n: number) => string;
  /** Tailwind colour for month totals, e.g. "text-primary" / "text-red-600". */
  totalClassName?: string;
  /** Rows shown before "Show all". */
  previewCount?: number;
  /** Search box appears above this many rows. */
  searchThreshold?: number;
  testId?: string;
};

// Shows the latest few rows; "Show all (N)" expands to month groups
// (current month open, older months collapsed); a search box appears for
// long lists. Rows themselves are rendered by the caller, unchanged.
export default function CollapsibleRecordList<T>({
  records,
  lang,
  getId,
  getDate,
  getAmount,
  getSearchText,
  renderRow,
  formatAmount,
  totalClassName = "text-primary",
  previewCount = 5,
  searchThreshold = 15,
  testId,
}: Props<T>) {
  const L = (en: string, ta: string) => (lang === "ta" ? ta : en);
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState("");
  const [openMonths, setOpenMonths] = useState<Set<string>>(() => new Set([currentMonthKey()]));

  const searching = query.trim().length > 0;
  const matches = useMemo(
    () => (searching ? sortByDateDesc(filterRecords(records, query, getSearchText), getDate) : []),
    [records, query, searching, getSearchText, getDate]
  );
  const groups = useMemo(() => (showAll ? groupByMonth(records, getDate, getAmount) : []), [showAll, records, getDate, getAmount]);

  if (records.length === 0) return null;

  const toggleMonth = (key: string) =>
    setOpenMonths((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const row = (r: T) => (
    <div key={getId(r)} data-testid="record-row">
      {renderRow(r)}
    </div>
  );

  return (
    <div className="mt-3" data-testid={testId}>
      {records.length > searchThreshold && (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={L("Search buyer, category, notes, date…", "வாங்குபவர், வகை, குறிப்பு, தேதி தேடு…")}
          className="w-full mb-2 border border-gray-200 dark:border-slate-600 rounded-lg px-2 py-1.5 text-xs bg-white dark:bg-slate-700 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary"
          data-testid={testId ? `${testId}-search` : undefined}
        />
      )}

      <div className={`space-y-1 overflow-y-auto ${showAll || searching ? "max-h-96" : "max-h-64"}`}>
        {searching ? (
          matches.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-3">{L("No matching records", "பொருந்தும் பதிவுகள் இல்லை")}</p>
          ) : (
            matches.map(row)
          )
        ) : !showAll ? (
          latestN(records, getDate, previewCount).map(row)
        ) : (
          groups.map((g) => {
            const open = openMonths.has(g.key);
            return (
              <div key={g.key} data-testid="record-month-group">
                <button
                  type="button"
                  onClick={() => toggleMonth(g.key)}
                  aria-expanded={open}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-gray-50 dark:bg-slate-700/60 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-700"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="text-gray-400 shrink-0">{open ? "▲" : "▼"}</span>
                    <span className="font-medium truncate">
                      {monthLabel(g.key, lang)} · {g.count} {g.count === 1 ? L("entry", "பதிவு") : L("entries", "பதிவுகள்")}
                    </span>
                  </span>
                  <span className={`font-semibold shrink-0 ${totalClassName}`}>{formatAmount(g.total)}</span>
                </button>
                {open && <div className="pl-1 mt-1 space-y-1">{g.items.map(row)}</div>}
              </div>
            );
          })
        )}
      </div>

      {!searching && records.length > previewCount && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-2 text-xs font-medium text-primary hover:underline"
          data-testid={testId ? `${testId}-toggle` : undefined}
        >
          {showAll ? L("Show less", "குறைவாகக் காட்டு") : L(`Show all (${records.length})`, `அனைத்தும் காட்டு (${records.length})`)}
        </button>
      )}
    </div>
  );
}
