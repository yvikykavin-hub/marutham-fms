"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useLang } from "../../lib/useLang";
import { parseRecoveryParams, establishRecoverySession, type RecoveryStatus } from "../../lib/recovery";
import { RECOVERY_OTP_ENABLED } from "../../lib/authFlags";
import NewPasswordForm from "../../components/NewPasswordForm";

type Status = "verifying" | RecoveryStatus;

export default function ResetPasswordPage() {
  const [lang] = useLang();
  const L = (en: string, ta: string) => (lang === "ta" ? ta : en);
  const [status, setStatus] = useState<Status>("verifying");

  useEffect(() => {
    let cancelled = false;
    // Read the token once, then strip it from the address bar/history so a
    // single-use token isn't left lying around or re-submitted on refresh.
    const params = parseRecoveryParams(window.location.href);
    if (params.kind !== "none") window.history.replaceState(null, "", window.location.pathname);

    establishRecoverySession(supabase.auth, params)
      .then((result) => {
        if (!cancelled) setStatus(result);
      })
      .catch((err) => {
        console.error("Recovery link verification failed:", err instanceof Error ? err.name : "unknown");
        if (!cancelled) setStatus("invalid");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-8 w-full max-w-md">
        <div className="text-center mb-6">
          <div className="text-4xl mb-3">🔑</div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">{L("Set New Password", "புதிய கடவுச்சொல் அமைக்கவும்")}</h1>
        </div>

        {status === "verifying" && (
          <div className="text-center py-6" data-testid="reset-verifying">
            <div className="text-2xl animate-spin inline-block">🔄</div>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">{L("Verifying your reset link...", "இணைப்பைச் சரிபார்க்கிறது...")}</p>
          </div>
        )}

        {status === "ready" && <NewPasswordForm lang={lang} />}

        {status === "wrong_browser" && (
          <div className="text-center" data-testid="reset-wrong-browser">
            <div className="text-4xl mb-3">🌐</div>
            <p className="text-amber-600 dark:text-amber-400 font-semibold">
              {L("This link was opened in a different browser", "இந்த இணைப்பு வேறு உலாவியில் திறக்கப்பட்டது")}
            </p>
            <p className="text-gray-500 dark:text-gray-400 text-sm mt-2">
              {L(
                "Open this link in the same browser where you requested the reset, or request a new link.",
                "கடவுச்சொல் மீட்டமைப்பைக் கோரிய அதே உலாவியில் இந்த இணைப்பைத் திறக்கவும், அல்லது புதிய இணைப்பைக் கோரவும்."
              )}
            </p>
            <p className="text-xs text-gray-400 mt-2">
              {L(
                "Tip: in Gmail, use ⋮ → \"Open in Chrome/Safari\" instead of the built-in viewer.",
                "குறிப்பு: Gmail-இல் ⋮ → \"Chrome/Safari-இல் திற\" என்பதைப் பயன்படுத்தவும்."
              )}
            </p>
            <Link
              href="/forgot-password"
              className="block w-full bg-green-600 hover:bg-green-700 text-white font-medium py-3 rounded-xl text-sm mt-5"
            >
              {L("Request a new link", "புதிய இணைப்பைக் கோரு")}
            </Link>
          </div>
        )}

        {status === "invalid" && (
          <div className="text-center" data-testid="reset-invalid">
            <div className="text-4xl mb-3">⏰</div>
            <p className="text-amber-600 dark:text-amber-400 font-semibold">
              {L("This reset link is invalid or has expired", "இந்த இணைப்பு செல்லாதது அல்லது காலாவதியானது")}
            </p>
            <p className="text-gray-500 dark:text-gray-400 text-sm mt-2">
              {L(
                "Reset links work only once and expire after a while. Please request a new one.",
                "மீட்டமைப்பு இணைப்பு ஒருமுறை மட்டுமே வேலை செய்யும்; சிறிது நேரத்தில் காலாவதியாகும். புதியதைக் கோரவும்."
              )}
            </p>
            <div className="flex flex-col gap-2 mt-5">
              <Link
                href="/forgot-password"
                className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-3 rounded-xl text-sm"
              >
                {L("Request a new link", "புதிய இணைப்பைக் கோரு")}
              </Link>
              {RECOVERY_OTP_ENABLED && (
                <Link
                  href="/forgot-password?mode=otp"
                  className="w-full border border-green-600 text-green-700 dark:text-green-400 font-medium py-3 rounded-xl text-sm"
                >
                  {L("Use the code from the email", "மின்னஞ்சல் குறியீட்டைப் பயன்படுத்து")}
                </Link>
              )}
            </div>
          </div>
        )}

        <p className="text-center text-sm text-gray-500 mt-4">
          <Link href="/login" className="text-green-600 hover:underline font-medium">
            {L("← Back to Login", "← உள்நுழைவுக்கு திரும்பு")}
          </Link>
        </p>
      </div>
    </div>
  );
}
