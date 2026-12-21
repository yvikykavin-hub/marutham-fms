import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "../../../../lib/rateLimit";
import { checkRecoveryLimit, recordRecoveryAttempt, RECOVERY_LIMITS } from "../../../../lib/recoveryRateLimit";
import { anonClient, normaliseIdentifier, resolveRecoveryEmail } from "./shared";

// POST { identifier: username or email }
// Sends ONE Supabase "Reset Password" email. Requested server-side (no PKCE),
// so the default template's link lands on /reset-password#access_token=…
// and works in any browser. With the custom template it also carries a code.
// Always answers { ok: true } for valid input so the response never reveals
// whether an account exists.
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const body = await req.json().catch(() => null);
    const identifier = normaliseIdentifier(body?.identifier);
    if (!identifier) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

    for (const [key, bucket] of [
      [`send:ip:${ip}`, RECOVERY_LIMITS.sendIp],
      [`send:id:${identifier}`, RECOVERY_LIMITS.sendId],
    ] as const) {
      const check = await checkRecoveryLimit(key, bucket);
      if (!check.allowed) {
        return NextResponse.json({ error: "rate_limited", remainingMinutes: check.remainingMinutes }, { status: 429 });
      }
    }
    // Counted whether or not the account exists, so limits can't be used to probe.
    await Promise.all([
      recordRecoveryAttempt(`send:ip:${ip}`, RECOVERY_LIMITS.sendIp),
      recordRecoveryAttempt(`send:id:${identifier}`, RECOVERY_LIMITS.sendId),
    ]);

    const email = await resolveRecoveryEmail(identifier);
    if (email) {
      const origin = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
      const { error } = await anonClient().auth.resetPasswordForEmail(email, { redirectTo: `${origin}/reset-password` });
      // Log the failure class only — never the address or any token.
      if (error) console.error("Recovery email send failed:", error.status, error.code ?? error.name);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
