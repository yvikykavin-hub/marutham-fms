// India Standard Time helpers. IST is a fixed UTC+05:30 offset (no DST), so
// the arithmetic below is exact regardless of the viewer's device timezone.
export const IST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export type ActivityPeriod = "today" | "week" | "month";

/**
 * Start of the current IST calendar period as an absolute instant:
 * - today: 00:00 IST today
 * - week:  00:00 IST on this week's Monday
 * - month: 00:00 IST on the 1st of this month
 */
export function istPeriodStart(period: ActivityPeriod, now: Date = new Date()): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS); // read with UTC getters = IST wall clock
  const y = ist.getUTCFullYear();
  const m = ist.getUTCMonth();
  let d = ist.getUTCDate();
  if (period === "week") {
    const daysSinceMonday = (ist.getUTCDay() + 6) % 7;
    d -= daysSinceMonday;
  } else if (period === "month") {
    d = 1;
  }
  return new Date(Date.UTC(y, m, d) - IST_OFFSET_MS);
}

/** e.g. "21 Dec 2026, 3:05 pm" in IST. */
export function formatIST(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}
