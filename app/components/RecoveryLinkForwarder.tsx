"use client";

import { useEffect } from "react";

// Safety net for password-reset emails sent with Supabase's DEFAULT template.
// When the redirect URL isn't on the project's Redirect URL allow-list (e.g. a
// Vercel preview deployment), Supabase falls back to the Site URL root, the
// proxy then bounces to /login, and the recovery tokens sit unused in the URL
// — the user just sees the sign-in page. Forward them to /reset-password.
export default function RecoveryLinkForwarder() {
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    if (pathname.startsWith("/reset-password")) return;

    const h = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
    const q = new URLSearchParams(search);
    const isRecovery =
      h.get("type") === "recovery" ||
      (q.get("type") === "recovery" && !!q.get("token_hash")) ||
      h.get("error_code") === "otp_expired" ||
      // PKCE recovery redirects carry only ?code=; the app uses no other code flows.
      (!!q.get("code") && (pathname === "/" || pathname === "/login"));

    if (isRecovery) window.location.replace(`/reset-password${search}${hash}`);
  }, []);
  return null;
}
