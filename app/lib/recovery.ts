// Password-recovery helpers shared by /forgot-password, /reset-password and
// the /api/auth/recover routes. Kept free of React so they can be unit-tested
// with a mocked Supabase client.

export const MIN_PASSWORD_LENGTH = 8;

/** Returns an error key, or null when the password is acceptable. */
export function passwordProblem(password: string, confirm: string): "length" | "strength" | "mismatch" | null {
  if (password.length < MIN_PASSWORD_LENGTH) return "length";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "strength";
  if (password !== confirm) return "mismatch";
  return null;
}

/** "yvikykavin@gmail.com" -> "y********n@gmail.com" (never reveals more than first/last char). */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local[0]}${"*".repeat(Math.min(local.length - 2, 8))}${local[local.length - 1]}@${domain}`;
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export const isUsername = (v: string) => /^[a-z0-9]{3,20}$/.test(v);

export type RecoveryParams =
  | { kind: "token_hash"; tokenHash: string }
  | { kind: "code"; code: string }
  | { kind: "hash"; accessToken: string; refreshToken: string }
  | { kind: "error"; description: string }
  | { kind: "none" };

/**
 * Reads whichever recovery token shape the link carries:
 *  - ?token_hash=...&type=recovery  (our email template — works in any browser)
 *  - #access_token=...&type=recovery (DEFAULT template for our server-side
 *                                     request: implicit flow, works in any browser)
 *  - ?code=...                      (PKCE; only works in the browser that asked)
 *  - ?error=... / #error=...        (Supabase redirect error, e.g. otp_expired)
 */
export function parseRecoveryParams(href: string): RecoveryParams {
  const url = new URL(href);
  const query = url.searchParams;
  const hash = new URLSearchParams(url.hash.startsWith("#") ? url.hash.slice(1) : url.hash);

  const errorDescription =
    query.get("error_description") || hash.get("error_description") || query.get("error") || hash.get("error");
  if (errorDescription) return { kind: "error", description: errorDescription };

  const tokenHash = query.get("token_hash");
  if (tokenHash) return { kind: "token_hash", tokenHash };

  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  if (accessToken && refreshToken) return { kind: "hash", accessToken, refreshToken };

  const code = query.get("code");
  if (code) return { kind: "code", code };

  return { kind: "none" };
}

type AuthResult = { error: { message: string; code?: string; name?: string } | null };

export type RecoveryStatus = "ready" | "invalid" | "wrong_browser";

/** A ?code= (PKCE) link opened somewhere other than the browser that requested it. */
export function isMissingVerifierError(error: { message: string; code?: string; name?: string }): boolean {
  return (
    error.code === "pkce_code_verifier_not_found" ||
    error.name === "AuthPKCECodeVerifierMissingError" ||
    /code verifier/i.test(error.message)
  );
}
export type RecoveryAuthClient = {
  getSession: () => Promise<{ data: { session: { user?: { recovery_sent_at?: string | null } } | null } }>;
  verifyOtp: (p: { token_hash: string; type: "recovery" }) => Promise<AuthResult>;
  exchangeCodeForSession: (code: string) => Promise<AuthResult>;
  setSession: (p: { access_token: string; refresh_token: string }) => Promise<AuthResult>;
};

// Recovery links expire after the project's OTP expiry (max 24h).
const RECOVERY_SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Turns the link's token into a session. Returns "ready", "invalid", or
 * "wrong_browser" (a PKCE ?code= link without its code verifier here).
 * For ?code= the browser client may already have auto-exchanged it during
 * initialisation (same-browser case), so an existing session is checked first
 * to avoid a second exchange of a single-use code — but only a session that
 * came from a recent recovery request counts, so someone who is merely logged
 * in on this device can't be mistaken for the link's owner.
 */
export async function establishRecoverySession(
  auth: RecoveryAuthClient,
  params: RecoveryParams
): Promise<RecoveryStatus> {
  switch (params.kind) {
    case "token_hash": {
      const { error } = await auth.verifyOtp({ token_hash: params.tokenHash, type: "recovery" });
      return error ? "invalid" : "ready";
    }
    case "hash": {
      const { error } = await auth.setSession({ access_token: params.accessToken, refresh_token: params.refreshToken });
      return error ? "invalid" : "ready";
    }
    case "code": {
      const { data } = await auth.getSession();
      const sentAt = data.session?.user?.recovery_sent_at;
      if (sentAt && Date.now() - new Date(sentAt).getTime() < RECOVERY_SESSION_MAX_AGE_MS) return "ready";
      const { error } = await auth.exchangeCodeForSession(params.code);
      if (!error) return "ready";
      return isMissingVerifierError(error) ? "wrong_browser" : "invalid";
    }
    default:
      return "invalid";
  }
}
