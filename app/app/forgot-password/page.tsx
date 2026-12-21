"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { supabase } from "../../lib/supabase";
import { useLang } from "../../lib/useLang";
import { isEmail, isUsername, maskEmail } from "../../lib/recovery";
import NewPasswordForm from "../../components/NewPasswordForm";
import { RECOVERY_OTP_ENABLED } from "../../lib/authFlags";

type Mode = "link" | "otp";
type Step = "request" | "sent" | "code" | "password";

const RESEND_COOLDOWN_S = 60;
// Supabase "Email OTP Length" is 6 by default but configurable (this project
// currently sends 8 digits), so accept any 6–10 digit code.
const CODE_RE = /^\d{6,10}$/;
const MAX_CODE_LEN = 10;

export default function ForgotPasswordPage() {
  const [lang] = useLang();
  const L = (en: string, ta: string) => (lang === "ta" ? ta : en);

  const [identifier, setIdentifier] = useState("");
  const [mode, setMode] = useState<Mode>("link");
  const [step, setStep] = useState<Step>("request");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);

  // /forgot-password?mode=otp (from an expired link) opens straight in code mode.
  useEffect(() => {
    Promise.resolve().then(() => {
      if (RECOVERY_OTP_ENABLED && new URLSearchParams(window.location.search).get("mode") === "otp") setMode("otp");
    });
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const normalised = identifier.trim().toLowerCase();
  const identifierValid = isEmail(normalised) || isUsername(normalised);
  // Masked only when the user typed an email themselves — for a username we
  // never show (or receive) the address, so the page can't confirm an account.
  const destination = isEmail(normalised) ? maskEmail(normalised) : L("the email registered to this username", "இந்த பயனர்பெயருக்கான மின்னஞ்சல்");

  const rateLimitedMsg = (mins?: number) =>
    L(`Too many attempts. Try again in ${mins ?? 15} minutes.`, `அதிக முயற்சிகள். ${mins ?? 15} நிமிடங்களில் மீண்டும் முயற்சிக்கவும்.`);

  const sendEmail = async (nextMode: Mode) => {
    setError("");
    if (!identifierValid) {
      setError(L("Enter your username or registered email.", "உங்கள் பயனர்பெயர் அல்லது மின்னஞ்சலை உள்ளிடவும்."));
      return;
    }
    if (cooldown > 0 || loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: normalised }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) {
        setError(rateLimitedMsg(body.remainingMinutes));
      } else if (!res.ok) {
        setError(L("Something went wrong. Please try again.", "ஏதோ தவறு. மீண்டும் முயற்சிக்கவும்."));
      } else {
        setMode(nextMode);
        setStep(nextMode === "otp" ? "code" : "sent");
        setCode("");
        setCooldown(RESEND_COOLDOWN_S);
      }
    } catch {
      setError(L("Network error. Check your connection.", "இணைய பிழை. இணைப்பைச் சரிபார்க்கவும்."));
    }
    setLoading(false);
  };

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!CODE_RE.test(code)) {
      setError(L("Enter the code from the email.", "மின்னஞ்சலில் உள்ள குறியீட்டை உள்ளிடவும்."));
      return;
    }
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/recover/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: normalised, token: code }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) {
        setError(rateLimitedMsg(body.remainingMinutes));
      } else if (!res.ok || !body.session) {
        setError(L("That code is wrong or has expired. Check it, or send a new one.", "குறியீடு தவறானது அல்லது காலாவதியானது. சரிபார்க்கவும் அல்லது புதியதை அனுப்பவும்."));
      } else {
        const { error: sessionError } = await supabase.auth.setSession(body.session);
        if (sessionError) {
          setError(L("Could not start the reset. Please try again.", "மீட்டமைப்பைத் தொடங்க முடியவில்லை."));
        } else {
          setStep("password");
          toast.success(L("Code verified", "குறியீடு சரிபார்க்கப்பட்டது"));
        }
      }
    } catch {
      setError(L("Network error. Check your connection.", "இணைய பிழை. இணைப்பைச் சரிபார்க்கவும்."));
    }
    setLoading(false);
  };

  const inputCls =
    "w-full border border-gray-200 dark:border-slate-600 rounded-xl px-4 py-3 text-sm bg-white dark:bg-slate-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500";
  const primaryBtn = "w-full bg-green-600 hover:bg-green-700 text-white font-medium py-3 rounded-xl text-sm transition-colors disabled:opacity-60";
  const linkBtn = "text-xs text-green-600 hover:underline font-medium disabled:text-gray-400 disabled:no-underline";

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-8 w-full max-w-md">
        <div className="text-center mb-6">
          <div className="text-4xl mb-3">🔐</div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">{L("Forgot Password", "கடவுச்சொல் மீட்டமை")}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {step === "request" && L("Enter your username or email", "உங்கள் பயனர்பெயர் அல்லது மின்னஞ்சலை உள்ளிடுங்கள்")}
            {step === "sent" && L("Check your email", "உங்கள் மின்னஞ்சலைச் சரிபாருங்கள்")}
            {step === "code" && L("Enter the code from the email", "மின்னஞ்சலில் உள்ள குறியீட்டை உள்ளிடவும்")}
            {step === "password" && L("Choose a new password", "புதிய கடவுச்சொல்லைத் தேர்வுசெய்க")}
          </p>
        </div>

        {step === "request" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendEmail(mode);
            }}
          >
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={L("Username or email", "பயனர்பெயர் அல்லது மின்னஞ்சல்")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              data-testid="recovery-identifier"
              className={inputCls}
            />
            <p className="text-xs text-gray-400 mt-1 mb-4">
              {mode === "otp"
                ? L("We'll email you a one-time code.", "ஒருமுறை குறியீட்டை மின்னஞ்சல் செய்வோம்.")
                : RECOVERY_OTP_ENABLED
                ? L("We'll email you a reset link (it also contains a one-time code).", "மீட்டமைப்பு இணைப்பை மின்னஞ்சல் செய்வோம் (ஒருமுறை குறியீடும் இருக்கும்).")
                : L("We'll email you a password reset link.", "கடவுச்சொல் மீட்டமைப்பு இணைப்பை மின்னஞ்சல் செய்வோம்.")}
            </p>
            {error && <p role="alert" className="text-red-500 text-xs mb-3">⚠️ {error}</p>}
            <button type="submit" disabled={loading} className={primaryBtn}>
              {loading ? "..." : mode === "otp" ? L("Send Code", "குறியீட்டை அனுப்பு") : L("Send Reset Link", "இணைப்பு அனுப்பு")}
            </button>
            {RECOVERY_OTP_ENABLED && (
            <div className="text-center mt-3">
              <button type="button" onClick={() => setMode(mode === "otp" ? "link" : "otp")} className={linkBtn} data-testid="toggle-recovery-mode">
                {mode === "otp" ? L("Send a link instead", "இணைப்பை அனுப்பு") : L("Send code instead", "குறியீட்டை அனுப்பு")}
              </button>
            </div>
            )}
          </form>
        )}

        {step === "sent" && (
          <div className="text-center" data-testid="recovery-sent">
            <div className="text-4xl mb-3">📧</div>
            <p className="text-gray-600 dark:text-gray-300 text-sm">
              {RECOVERY_OTP_ENABLED
                ? L(
                    `If an account matches, a reset link and a one-time code were sent to ${destination}.`,
                    `கணக்கு இருந்தால், மீட்டமைப்பு இணைப்பும் ஒருமுறை குறியீடும் ${destination} க்கு அனுப்பப்பட்டன.`
                  )
                : L(
                    `If an account matches, a password reset link was sent to ${destination}.`,
                    `கணக்கு இருந்தால், கடவுச்சொல் மீட்டமைப்பு இணைப்பு ${destination} க்கு அனுப்பப்பட்டது.`
                  )}
            </p>
            <p className="text-xs text-gray-400 mt-2">
              {RECOVERY_OTP_ENABLED
                ? L("Open the link on this device, or enter the code here. Check spam if it doesn't arrive.", "இந்த சாதனத்தில் இணைப்பைத் திறக்கவும், அல்லது குறியீட்டை இங்கே உள்ளிடவும்.")
                : L("Open the link in the email to set a new password. It works once and expires in about an hour. Check spam if it doesn't arrive.", "மின்னஞ்சலில் உள்ள இணைப்பைத் திறந்து புதிய கடவுச்சொல்லை அமைக்கவும். ஒருமுறை மட்டுமே; சுமார் ஒரு மணி நேரத்தில் காலாவதியாகும். வரவில்லை என்றால் ஸ்பேமைப் பார்க்கவும்.")}
            </p>
            {RECOVERY_OTP_ENABLED && (
              <button type="button" onClick={() => { setStep("code"); setError(""); }} className={`${primaryBtn} mt-4`}>
                {L("I have a code", "என்னிடம் குறியீடு உள்ளது")}
              </button>
            )}
            <button type="button" onClick={() => sendEmail("link")} disabled={cooldown > 0 || loading} className={`${linkBtn} mt-3`}>
              {cooldown > 0 ? L(`Resend in ${cooldown}s`, `${cooldown} வி. பிறகு மீண்டும் அனுப்பு`) : L("Resend email", "மீண்டும் அனுப்பு")}
            </button>
            {error && <p role="alert" className="text-red-500 text-xs mt-3">⚠️ {error}</p>}
          </div>
        )}

        {RECOVERY_OTP_ENABLED && step === "code" && (
          <form onSubmit={verifyCode} data-testid="recovery-code-step">
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3 text-center">
              {L(`Code sent to ${destination}.`, `குறியீடு ${destination} க்கு அனுப்பப்பட்டது.`)}
            </p>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={MAX_CODE_LEN}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, MAX_CODE_LEN))}
              placeholder="••••••••"
              data-testid="recovery-code"
              className={`${inputCls} text-center tracking-[0.5em] text-lg font-semibold`}
            />
            <p className="text-xs text-gray-400 mt-1 mb-3 text-center">
              {L("The code expires after a short time and works once.", "குறியீடு சிறிது நேரத்தில் காலாவதியாகும்; ஒருமுறை மட்டுமே.")}
            </p>
            {error && <p role="alert" className="text-red-500 text-xs mb-3">⚠️ {error}</p>}
            <button type="submit" disabled={loading || !CODE_RE.test(code)} className={primaryBtn}>
              {loading ? "..." : L("Verify Code", "குறியீட்டைச் சரிபார்")}
            </button>
            <div className="flex justify-between mt-3">
              <button type="button" onClick={() => { setStep("request"); setError(""); }} className={linkBtn}>
                {L("Change username/email", "பயனர்பெயரை மாற்று")}
              </button>
              <button type="button" onClick={() => sendEmail("otp")} disabled={cooldown > 0 || loading} className={linkBtn} data-testid="recovery-resend">
                {cooldown > 0 ? L(`Resend in ${cooldown}s`, `${cooldown} வி. பிறகு`) : L("Resend code", "மீண்டும் அனுப்பு")}
              </button>
            </div>
          </form>
        )}

        {step === "password" && <NewPasswordForm lang={lang} />}

        <p className="text-center text-sm text-gray-500 mt-4">
          <Link href="/login" className="text-green-600 hover:underline font-medium">
            {L("← Back to Login", "← உள்நுழைவுக்கு திரும்பு")}
          </Link>
        </p>
      </div>
    </div>
  );
}
