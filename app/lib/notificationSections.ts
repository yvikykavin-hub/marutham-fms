// Section order for the notification bell. Pure so it can be unit-tested.
//   1) Water / Motor — every motor-sharing notice (my turn, neighbour's turn,
//      ending soon, starts/ends today/tomorrow), whatever its severity
//   2) Urgent  — remaining danger items
//   3) Updates — everything else (fertilizer/crop, harvest, milk payment, tractor oil…)
//   4) Tips    — seasonal tips, always last
// Inside each section: danger > warning > success > info (stable otherwise).

export type NotificationSeverity = "danger" | "warning" | "info" | "success";
export type SectionKey = "motor" | "urgent" | "updates" | "tips";

const SEVERITY_RANK: Record<NotificationSeverity, number> = { danger: 0, warning: 1, success: 2, info: 3 };

export const isMotorNotification = (id: string) => id.startsWith("motor-");
export const isTipNotification = (id: string) => id.startsWith("seasonal-");

export function sectionOf(item: { id: string; severity: NotificationSeverity }): SectionKey {
  if (isMotorNotification(item.id)) return "motor";
  if (isTipNotification(item.id)) return "tips";
  return item.severity === "danger" ? "urgent" : "updates";
}

export function groupNotifications<T extends { id: string; severity: NotificationSeverity }>(
  items: T[]
): { key: SectionKey; items: T[] }[] {
  const order: SectionKey[] = ["motor", "urgent", "updates", "tips"];
  return order
    .map((key) => ({
      key,
      items: items
        .map((item, i) => ({ item, i }))
        .filter(({ item }) => sectionOf(item) === key)
        .sort((a, b) => (SEVERITY_RANK[a.item.severity] ?? 3) - (SEVERITY_RANK[b.item.severity] ?? 3) || a.i - b.i)
        .map(({ item }) => item),
    }))
    .filter((s) => s.items.length > 0);
}
