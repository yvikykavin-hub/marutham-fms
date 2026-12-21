"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { supabase } from "../lib/supabase";
import { passwordProblem, MIN_PASSWORD_LENGTH } from "../lib/recovery";
import { clearLockedCookie } from "../lib/lockCookie";

// Final step of both recovery methods (link and code). Requires an active
// recovery session; sets the new password, signs out everywhere and sends the
// user to /login.
export default function NewPasswordForm({ lang }: { lang: "en" | "ta" }) {
  const L = (en: string, ta: string) => (lang === "ta" ? ta : en);
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const messages = {
    length: L(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`, `கடவுச்சொல் குறைந்தது ${MIN_PASSWORD_LENGTH} எழுத்துகள் இருக்க வேண்டும்`),
    strength: L("Use at least one letter and one number", "குறைந்தது ஒரு எழுத்து மற்றும் ஒரு எண் சேர்க்கவும்"),
    mismatch: L("Passwords do not match", "கடவுச்சொற்கள் பொருந்தவில்லை"),
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const problem = passwordProblem(password, confirm);
    if (problem) {
      setError(messages[problem]);
      return;
    }
    setError("");
    setSaving(true);

    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setSaving(false);
      const sessionGone = /session/i.test(updateError.message);
      setError(
        sessionGone
          ? L("This reset session has expired. Please request a new link or code.", "இந்த மீட்டமைப்பு காலாவதியானது. புதிய இணைப்பு அல்லது குறியீட்டைக் கோரவும்.")
          : /different from the old|same/i.test(updateError.message)
          ? L("New password must be different from the old one.", "புதிய கடவுச்சொல் பழையதிலிருந்து வேறுபட வேண்டும்.")
          : L("Could not update password. Please try again.", "கடவுச்சொல்லை மாற்ற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.")
      );
      return;
    }

    // Revoke every session for this account (including the recovery one) so
    // the user signs in fresh with the new password.
    const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
    if (signOutError) await supabase.auth.signOut({ scope: "local" });
    try {
      localStorage.removeItem("marutham_current_user");
    } catch {
      // storage unavailable — nothing to clear
    }
    clearLockedCookie();

    toast.success(L("Password updated. Please sign in.", "கடவுச்சொல் மாற்றப்பட்டது. உள்நுழையவும்."));
    router.replace("/login");
  };

  const inputCls =
    "w-full border border-gray-200 dark:border-slate-600 rounded-xl px-4 py-3 text-sm bg-white dark:bg-slate-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500";

  return (
    <form onSubmit={submit} data-testid="new-password-form">
      <input
        type={show ? "text" : "password"}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder={L(`New password (min ${MIN_PASSWORD_LENGTH} chars)`, `புதிய கடவுச்சொல் (குறைந்தது ${MIN_PASSWORD_LENGTH})`)}
        autoComplete="new-password"
        required
        className={`${inputCls} mb-3`}
      />
      <input
        type={show ? "text" : "password"}
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        placeholder={L("Confirm new password", "புதிய கடவுச்சொல்லை உறுதிப்படுத்தவும்")}
        autoComplete="new-password"
        required
        className={`${inputCls} mb-2`}
      />
      <label className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-3">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
        {L("Show password", "கடவுச்சொல்லைக் காட்டு")}
      </label>
      <p className="text-xs text-gray-400 mb-3">
        {L(`At least ${MIN_PASSWORD_LENGTH} characters, with a letter and a number.`, `குறைந்தது ${MIN_PASSWORD_LENGTH} எழுத்துகள், ஒரு எழுத்து மற்றும் ஒரு எண்.`)}
      </p>
      {error && (
        <p role="alert" className="text-red-500 text-xs mb-3">
          ⚠️ {error}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-3 rounded-xl text-sm disabled:opacity-60"
      >
        {saving ? "..." : L("Set New Password", "புதிய கடவுச்சொல் அமை")}
      </button>
    </form>
  );
}
