import { supabase } from "./supabase";

export type ActionType = "added" | "updated" | "deleted";

export type ModuleType =
  | "Milk Collection"
  | "Cow Expense"
  | "Milk Payment"
  | "Milk Rate"
  | "Crop"
  | "Farm"
  | "Income"
  | "Expense"
  | "Animal"
  | "Livestock Expense"
  | "Tractor"
  | "Tractor Diesel"
  | "Tractor Usage"
  | "Tractor Oil"
  | "Tractor Maintenance"
  | "Machinery"
  | "Land Details"
  | "Land Document"
  | "Motor Sharing"
  | "Goat Income"
  | "Goat Expense"
  | "Hen Income"
  | "Hen Expense"
  | "Payment";

/**
 * Optional farm/crop context stored alongside a log row so the Activity page
 * can show "Farm › Crop" and filter by farm or crop. Every field is optional —
 * rows written without context (and all pre-existing rows) still render.
 */
export type ActivityContext = {
  recordId?: string | null;
  farmId?: string | null;
  cultivationId?: string | null;
  cropType?: string | null;
  farmName?: string | null;
  cropName?: string | null;
};

const DISPLAY_NAMES: Record<string, string> = {
  kavin: "Kavin",
  sachin: "Sachin",
  madhu: "Madhu",
  unknown: "Unknown",
};

// One user action = one row. A double-tap on Save, or a handler that ends up
// logging the same thing twice, produces an identical key within this window
// and the second call is dropped.
const DEDUPE_WINDOW_MS = 2000;
const recentKeys = new Map<string, number>();

function isDuplicate(key: string): boolean {
  const now = Date.now();
  for (const [k, t] of recentKeys) {
    if (now - t > DEDUPE_WINDOW_MS) recentKeys.delete(k);
  }
  if (recentKeys.has(key)) return true;
  recentKeys.set(key, now);
  return false;
}

// Exported for unit tests only.
export function __resetActivityLogDedupe() {
  recentKeys.clear();
}

/**
 * Writes one activity_logs row. Never throws and never rejects: a logging
 * failure must not break (or block on an error path) the save that triggered
 * it, but it is always reported with console.error instead of being swallowed.
 */
export async function logActivity(
  action: ActionType,
  module: ModuleType,
  description: string,
  idOrContext?: string | ActivityContext | null
): Promise<void> {
  try {
    const ctx: ActivityContext = typeof idOrContext === "string" ? { recordId: idOrContext } : idOrContext ?? {};

    const key = [action, module, description, ctx.recordId ?? "", ctx.cultivationId ?? "", ctx.farmId ?? ""].join("|");
    if (isDuplicate(key)) return;

    const username = (typeof localStorage !== "undefined" && localStorage.getItem("marutham_current_user")) || "unknown";
    const displayName = DISPLAY_NAMES[username] || username;

    const base = {
      username,
      display_name: displayName,
      action,
      module,
      description,
      record_id: ctx.recordId || null,
    };
    const hasContext = !!(ctx.farmId || ctx.cultivationId || ctx.cropType || ctx.farmName || ctx.cropName);
    const withContext = hasContext
      ? {
          ...base,
          farm_id: ctx.farmId || null,
          cultivation_id: ctx.cultivationId || null,
          crop_type: ctx.cropType || null,
          farm_name: ctx.farmName || null,
          crop_name: ctx.cropName || null,
        }
      : base;

    const { error } = await supabase.from("activity_logs").insert(withContext);
    if (!error) return;

    // The context columns are added by a manual migration. If it hasn't been
    // run yet (PostgREST: PGRST204 unknown column / PG 42703), keep the log by
    // retrying without them rather than losing the entry.
    if (hasContext && (error.code === "PGRST204" || error.code === "42703")) {
      const { error: retryError } = await supabase.from("activity_logs").insert(base);
      if (retryError) console.error("Activity log insert failed:", retryError.message);
      return;
    }
    console.error("Activity log insert failed:", error.message);
  } catch (error) {
    console.error("Activity log error:", error);
  }
}

export const ActivityLog = {
  added: (module: ModuleType, description: string, idOrContext?: string | ActivityContext | null) =>
    logActivity("added", module, description, idOrContext),

  updated: (module: ModuleType, description: string, idOrContext?: string | ActivityContext | null) =>
    logActivity("updated", module, description, idOrContext),

  deleted: (module: ModuleType, description: string, idOrContext?: string | ActivityContext | null) =>
    logActivity("deleted", module, description, idOrContext),
};
