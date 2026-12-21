import { createClient } from "@supabase/supabase-js";

// Server-only rate limiting for the password-recovery routes. Same pattern as
// loginRateLimit.ts (Supabase-table backed, so it holds across Vercel
// instances) but on its own table, auth_recovery_rate_limits, created by the
// 2026 improvements migration. If that table isn't there yet, an in-memory
// limiter still applies per server instance, so the routes are never unlimited.
const TABLE = "auth_recovery_rate_limits";

export type RecoveryLimitResult = { allowed: true } | { allowed: false; remainingMinutes: number };

type Bucket = { max: number; windowMs: number };

export const RECOVERY_LIMITS = {
  // Email sends (link + code): per IP and per account identifier.
  sendIp: { max: 5, windowMs: 15 * 60 * 1000 },
  sendId: { max: 3, windowMs: 15 * 60 * 1000 },
  // Wrong 6-digit codes: per account identifier and per IP.
  verifyId: { max: 5, windowMs: 15 * 60 * 1000 },
  verifyIp: { max: 10, windowMs: 15 * 60 * 1000 },
} satisfies Record<string, Bucket>;

const memory = new Map<string, { count: number; windowStart: number }>();

function serviceClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

function memoryCheck(key: string, bucket: Bucket, now: number): RecoveryLimitResult {
  const entry = memory.get(key);
  if (!entry || now - entry.windowStart > bucket.windowMs) return { allowed: true };
  if (entry.count >= bucket.max) {
    return { allowed: false, remainingMinutes: Math.max(1, Math.ceil((entry.windowStart + bucket.windowMs - now) / 60000)) };
  }
  return { allowed: true };
}

function memoryHit(key: string, bucket: Bucket, now: number) {
  const entry = memory.get(key);
  if (!entry || now - entry.windowStart > bucket.windowMs) memory.set(key, { count: 1, windowStart: now });
  else entry.count += 1;
}

/** Checks without counting. */
export async function checkRecoveryLimit(key: string, bucket: Bucket): Promise<RecoveryLimitResult> {
  const now = Date.now();
  const mem = memoryCheck(key, bucket, now);
  if (!mem.allowed) return mem;

  const { data: row, error } = await serviceClient()
    .from(TABLE)
    .select("attempt_count, window_start, locked_until")
    .eq("identifier", key)
    .maybeSingle();
  if (error || !row) return { allowed: true };

  if (row.locked_until && new Date(row.locked_until).getTime() > now) {
    return { allowed: false, remainingMinutes: Math.ceil((new Date(row.locked_until).getTime() - now) / 60000) };
  }
  if (now - new Date(row.window_start).getTime() > bucket.windowMs) return { allowed: true };
  if (row.attempt_count >= bucket.max) return { allowed: false, remainingMinutes: Math.ceil(bucket.windowMs / 60000) };
  return { allowed: true };
}

/** Counts one attempt against the key. */
export async function recordRecoveryAttempt(key: string, bucket: Bucket): Promise<void> {
  const now = Date.now();
  memoryHit(key, bucket, now);

  const supabase = serviceClient();
  const { data: row, error } = await supabase
    .from(TABLE)
    .select("attempt_count, window_start")
    .eq("identifier", key)
    .maybeSingle();
  if (error) return; // table not migrated yet — memory limiter already counted

  const windowStart = row ? new Date(row.window_start).getTime() : 0;
  const expired = !row || now - windowStart > bucket.windowMs;
  const count = expired ? 1 : (row.attempt_count ?? 0) + 1;
  await supabase.from(TABLE).upsert({
    identifier: key,
    attempt_count: count,
    window_start: new Date(expired ? now : windowStart).toISOString(),
    locked_until: count >= bucket.max ? new Date(now + bucket.windowMs).toISOString() : null,
    updated_at: new Date(now).toISOString(),
  });
}

export async function clearRecoveryLimit(key: string): Promise<void> {
  memory.delete(key);
  await serviceClient().from(TABLE).delete().eq("identifier", key);
}
