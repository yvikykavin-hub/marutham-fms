import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "../../../../../lib/rateLimit";
import {
  checkRecoveryLimit,
  recordRecoveryAttempt,
  clearRecoveryLimit,
  RECOVERY_LIMITS,
} from "../../../../../lib/recoveryRateLimit";
import { anonClient, normaliseIdentifier, resolveRecoveryEmail } from "../shared";
import { RECOVERY_OTP_ENABLED } from "../../../../../lib/authFlags";

// POST { identifier, token } — verifies the emailed recovery code server-side
// (the browser may only know the username, never the email) and hands back a
// short-lived recovery session, exactly like /api/auth/login does.
export async function POST(req: NextRequest) {
  // Code recovery is off until custom SMTP lets the email carry a code.
  if (!RECOVERY_OTP_ENABLED) return NextResponse.json({ error: "not_found" }, { status: 404 });
  try {
    const ip = getClientIp(req);
    const body = await req.json().catch(() => null);
    const identifier = normaliseIdentifier(body?.identifier);
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    if (!identifier || !/^\d{6,10}$/.test(token)) {
      return NextResponse.json({ error: "invalid_code" }, { status: 400 });
    }

    const idKey = `verify:id:${identifier}`;
    const ipKey = `verify:ip:${ip}`;
    for (const [key, bucket] of [
      [idKey, RECOVERY_LIMITS.verifyId],
      [ipKey, RECOVERY_LIMITS.verifyIp],
    ] as const) {
      const check = await checkRecoveryLimit(key, bucket);
      if (!check.allowed) {
        return NextResponse.json({ error: "rate_limited", remainingMinutes: check.remainingMinutes }, { status: 429 });
      }
    }

    const fail = async () => {
      await Promise.all([
        recordRecoveryAttempt(idKey, RECOVERY_LIMITS.verifyId),
        recordRecoveryAttempt(ipKey, RECOVERY_LIMITS.verifyIp),
      ]);
      // Same answer for unknown account, wrong code and expired code.
      return NextResponse.json({ error: "invalid_code" }, { status: 400 });
    };

    const email = await resolveRecoveryEmail(identifier);
    if (!email) return fail();

    const { data, error } = await anonClient().auth.verifyOtp({ email, token, type: "recovery" });
    if (error || !data.session) return fail();

    await clearRecoveryLimit(idKey);
    return NextResponse.json({
      session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token },
    });
  } catch {
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
