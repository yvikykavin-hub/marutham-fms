import { createClient } from "@supabase/supabase-js";
import { isEmail, isUsername } from "../../../../lib/recovery";

// Server-only. Resolves a username-or-email to the account's email using the
// service role. The email never leaves the server.

export function normaliseIdentifier(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  if (!v || v.length > 254) return null;
  return isEmail(v) || isUsername(v) ? v : null;
}

const escapeLike = (v: string) => v.replace(/[\\%_]/g, (c) => "\\" + c);

export async function resolveRecoveryEmail(identifier: string): Promise<string | null> {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const query = admin.from("profiles").select("email");
  const { data, error } = isEmail(identifier)
    ? await query.ilike("email", escapeLike(identifier)).limit(1).maybeSingle()
    : await query.eq("username", identifier).limit(1).maybeSingle();
  if (error) {
    console.error("Recovery profile lookup failed:", error.code);
    return null;
  }
  return data?.email ?? null;
}

export function anonClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
