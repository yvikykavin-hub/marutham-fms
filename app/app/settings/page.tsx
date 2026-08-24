"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import Sidebar from "../../components/Sidebar";
import { supabase } from "../../lib/supabase";
import { useLang } from "../../lib/useLang";
import { clearLockedCookie } from "../../lib/lockCookie";

export default function SettingsPage() {
  const [lang, setLang] = useLang();
  const L = (en: string, ta: string) => (lang === "ta" ? ta : en);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const [dbStats, setDbStats] = useState<{
    // Real size from API
    usedBytes: number | null;
    usedMB: number | null;
    remainingMB: number | null;
    percentUsed: number | null;
    // Fallback estimate
    useEstimate: boolean;
    estimatedMB: number | null;
    // Record counts
    totalRecords: number;
    breakdown: { label: string; labelTa: string; count: number; icon: string }[];
    loading: boolean;
    error: boolean;
  }>({
    usedBytes: null,
    usedMB: null,
    remainingMB: null,
    percentUsed: null,
    useEstimate: false,
    estimatedMB: null,
    totalRecords: 0,
    breakdown: [],
    loading: false,
    error: false,
  });

  const LIMIT_MB = 500; // Supabase free tier

  // Average bytes per record based on this app's table types
  const AVG_BYTES_PER_RECORD = 800;

  const fetchDbStats = async () => {
    setDbStats((prev) => ({ ...prev, loading: true }));

    try {
      // Count records from major tables
      const tables = [
        { table: "milk_collections", label: "Milk Records", labelTa: "பால் பதிவுகள்", icon: "🥛" },
        { table: "income_records", label: "Income Records", labelTa: "வருமான பதிவுகள்", icon: "💰" },
        { table: "expense_records", label: "Expense Records", labelTa: "செலவு பதிவுகள்", icon: "💸" },
        { table: "tractor_usage", label: "Tractor Usage", labelTa: "டிராக்டர் பயன்பாடு", icon: "🚜" },
        { table: "tractor_diesel", label: "Diesel Records", labelTa: "டீசல் பதிவுகள்", icon: "⛽" },
        { table: "activity_logs", label: "Activity Logs", labelTa: "செயல்பாடு பதிவுகள்", icon: "📋" },
        { table: "fertilizer_applications", label: "Fertilizer Records", labelTa: "உர பதிவுகள்", icon: "🌱" },
        { table: "cultivations", label: "Cultivations", labelTa: "பயிர் பதிவுகள்", icon: "🌾" },
        { table: "farms", label: "Farms", labelTa: "பண்ணை பதிவுகள்", icon: "🏡" },
      ];

      // Fetch counts + real size in parallel
      const [counts, sizeResponse] = await Promise.all([
        Promise.all(
          tables.map(async (t) => {
            // Supabase resolves failures as { error } rather than throwing —
            // surface it so a genuine failure reaches the catch block below
            // instead of silently reporting "0 records".
            const { count, error } = await supabase.from(t.table).select("*", { count: "exact", head: true });
            if (error) throw error;
            return { label: t.label, labelTa: t.labelTa, icon: t.icon, count: count || 0 };
          })
        ),
        fetch("/api/db-size")
          .then((r) => r.json())
          .catch(() => ({ success: false, useEstimate: true })),
      ]);

      const totalRecords = counts.reduce((sum, c) => sum + c.count, 0);

      // Calculate size
      let usedMB: number | null = null;
      let usedBytes: number | null = null;
      let remainingMB: number | null = null;
      let percentUsed: number | null = null;
      let useEstimate = false;
      let estimatedMB: number | null = null;

      if (sizeResponse.success && sizeResponse.bytes) {
        // Real size from PostgreSQL
        usedBytes = Number(sizeResponse.bytes);
        usedMB = usedBytes / (1024 * 1024);
        remainingMB = LIMIT_MB - usedMB;
        percentUsed = (usedMB / LIMIT_MB) * 100;
      } else {
        // Estimate from record count
        useEstimate = true;
        const estimatedBytes = totalRecords * AVG_BYTES_PER_RECORD;
        estimatedMB = estimatedBytes / (1024 * 1024);
        remainingMB = LIMIT_MB - estimatedMB;
        percentUsed = (estimatedMB / LIMIT_MB) * 100;
      }

      setDbStats({
        usedBytes,
        usedMB,
        remainingMB: Math.max(0, remainingMB || 0),
        percentUsed: Math.min(100, percentUsed || 0),
        useEstimate,
        estimatedMB,
        totalRecords,
        breakdown: counts,
        loading: false,
        error: false,
      });
    } catch {
      setDbStats((prev) => ({
        ...prev,
        loading: false,
        error: true,
      }));
    }
  };

  useEffect(() => {
    // Deferred via microtask rather than called synchronously in the effect
    // body — fetchDbStats's first statement is a setState call before its
    // first await, which trips the cascading-render lint rule otherwise.
    Promise.resolve().then(() => {
      fetchDbStats();
    });
  }, []);

  const handleLogout = async () => {
    const confirmed = window.confirm(
      L("Logout from this device?", "இந்த சாதனத்தில் இருந்து வெளியேற விரும்புகிறீர்களா?")
    );
    if (!confirmed) return;
    setLoading(true);
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }
    clearLockedCookie();
    router.push("/login");
  };

  const handleLogoutAll = async () => {
    const confirmed = window.confirm(
      L(
        "This will logout from ALL devices. Continue?",
        "இது அனைத்து சாதனங்களிலும் இருந்து வெளியேற்றும். தொடரவா?"
      )
    );
    if (!confirmed) return;
    setLoading(true);
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }
    clearLockedCookie();
    router.push("/login");
  };

  return (
    <div className="flex h-screen overflow-hidden bg-page">
      <Sidebar lang={lang} setLang={setLang} />

      <main className="flex-1 overflow-y-auto p-4">
        <div className="max-w-3xl mx-auto flex flex-col gap-4">

          <div className="flex items-center justify-between flex-wrap gap-2">
            <Link href="/" className="text-primary hover:text-primary text-sm font-semibold">
              ← {L("Back to Dashboard", "முகப்புக்கு திரும்பு")}
            </Link>
            <h1 className="text-xl font-bold text-primary">⚙️ {L("Settings", "அமைப்புகள்")}</h1>
            <button
              onClick={() => setLang(lang === "ta" ? "en" : "ta")}
              className="px-3 py-1.5 rounded-lg border border-primary/40 text-primary text-sm font-medium hover:bg-green-50 transition"
            >
              {lang === "ta" ? "English" : "தமிழ்"}
            </button>
          </div>

          {/* DB Stats Card */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm p-5 border border-gray-100 dark:border-slate-700 max-w-md">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200">
                🗄️ {L("Database Usage", "தரவுத்தள பயன்பாடு")}
              </h2>
              <button
                onClick={fetchDbStats}
                disabled={dbStats.loading}
                className="text-xs text-primary hover:underline disabled:opacity-50"
              >
                {dbStats.loading ? L("Loading...", "ஏற்றுகிறோம்...") : "🔄 " + L("Refresh", "புதுப்பி")}
              </button>
            </div>

            {dbStats.error ? (
              <div className="text-center py-6">
                <p className="text-2xl mb-2">⚠️</p>
                <p className="text-xs text-red-500">
                  {L("Failed to load stats", "புள்ளிவிவரம் ஏற்றவில்லை")}
                </p>
                <button onClick={fetchDbStats} className="text-xs text-primary underline mt-2">
                  {L("Try again", "மீண்டும்")}
                </button>
              </div>
            ) : dbStats.loading ? (
              <div className="space-y-3">
                <div className="h-24 bg-gray-100 dark:bg-slate-700 rounded-xl animate-pulse" />
                <div className="h-4 bg-gray-100 dark:bg-slate-700 rounded-lg animate-pulse" />
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-8 bg-gray-100 dark:bg-slate-700 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {/* ── MAIN SIZE DISPLAY ── */}
                <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 rounded-2xl p-4 border border-green-100 dark:border-green-800/30">
                  {/* Used / Total */}
                  <div className="flex items-end justify-between mb-3">
                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-0.5">{L("Used", "பயன்படுத்தியது")}</p>
                      <p className="text-3xl font-bold text-green-700 dark:text-green-400">
                        {dbStats.useEstimate
                          ? `~${(dbStats.estimatedMB || 0).toFixed(2)} MB`
                          : `${(dbStats.usedMB || 0).toFixed(2)} MB`}
                      </p>
                      {dbStats.useEstimate && (
                        <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                          {L("≈ Estimated", "≈ மதிப்பீடு")}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-0.5">{L("Remaining", "மீதமுள்ளது")}</p>
                      <p className="text-xl font-bold text-gray-700 dark:text-gray-300">
                        {(dbStats.remainingMB || 0).toFixed(1)} MB
                      </p>
                      <p className="text-xs text-gray-400">{L("of 500 MB", "500 MB இல்")}</p>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div>
                    <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                      <span>0 MB</span>
                      <span
                        className={`font-medium ${
                          (dbStats.percentUsed || 0) > 80
                            ? "text-red-500"
                            : (dbStats.percentUsed || 0) > 60
                            ? "text-amber-500"
                            : "text-green-600"
                        }`}
                      >
                        {(dbStats.percentUsed || 0).toFixed(1)}%
                      </span>
                      <span>500 MB</span>
                    </div>
                    <div className="w-full h-3 bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          (dbStats.percentUsed || 0) > 80
                            ? "bg-red-500"
                            : (dbStats.percentUsed || 0) > 60
                            ? "bg-amber-500"
                            : "bg-green-500"
                        }`}
                        style={{ width: `${Math.min(100, dbStats.percentUsed || 0)}%` }}
                      />
                    </div>
                  </div>

                  {/* Status message */}
                  <p
                    className={`text-xs mt-2 font-medium ${
                      (dbStats.percentUsed || 0) > 80
                        ? "text-red-500"
                        : (dbStats.percentUsed || 0) > 60
                        ? "text-amber-600"
                        : "text-green-600 dark:text-green-400"
                    }`}
                  >
                    {(dbStats.percentUsed || 0) > 80
                      ? L("⚠️ Storage running low!", "⚠️ சேமிப்பிடம் குறைகிறது!")
                      : (dbStats.percentUsed || 0) > 60
                      ? L("📊 Moderate usage", "📊 மிதமான பயன்பாடு")
                      : L("✅ Plenty of space left", "✅ நிறைய இடம் உள்ளது")}
                  </p>
                </div>

                {/* ── RECORD COUNTS ── */}
                <div>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-2">
                    {L("Records by category", "பிரிவு வாரியாக பதிவுகள்")}
                  </p>
                  <div className="space-y-1.5">
                    {dbStats.breakdown
                      .filter((b) => b.count > 0)
                      .sort((a, b) => b.count - a.count)
                      .map((item, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between py-1.5 border-b border-gray-100 dark:border-slate-700 last:border-0"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm">{item.icon}</span>
                            <span className="text-xs text-gray-600 dark:text-gray-400">{L(item.label, item.labelTa)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-gray-100 dark:bg-slate-700 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-green-500 rounded-full"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (item.count / Math.max(...dbStats.breakdown.map((b) => b.count))) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 min-w-[30px] text-right">
                              {item.count.toLocaleString("en-IN")}
                            </span>
                          </div>
                        </div>
                      ))}

                    {dbStats.breakdown.every((b) => b.count === 0) && (
                      <p className="text-xs text-gray-400 text-center py-4">
                        {L("No records found", "பதிவுகள் இல்லை")}
                      </p>
                    )}
                  </div>

                  {/* Total records */}
                  <div className="flex justify-between items-center pt-2 mt-1 border-t border-gray-200 dark:border-slate-600">
                    <span className="text-xs font-medium text-gray-600 dark:text-gray-400">
                      {L("Total Records", "மொத்த பதிவுகள்")}
                    </span>
                    <span className="text-sm font-bold text-gray-800 dark:text-gray-200">
                      {dbStats.totalRecords.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>

                {/* ── FOOTER NOTE ── */}
                {dbStats.useEstimate && (
                  <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl px-3 py-2">
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                      ℹ️{" "}
                      {L(
                        "Size is estimated. For exact size check Supabase dashboard → Settings → Database",
                        "அளவு மதிப்பீடு செய்யப்பட்டது. சரியான அளவுக்கு Supabase dashboard → Settings → Database பார்க்கவும்"
                      )}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl shadow-sm p-6 max-w-md border border-gray-100">
            <h2 className="text-base font-semibold text-gray-800 mb-4">
              🔐 {L("Session Management", "அமர்வு நிர்வாகம்")}
            </h2>

            <p className="text-xs text-gray-500 mb-6">
              {L("Manage your login sessions across devices.", "உங்கள் சாதனங்களில் உள்நுழைவு அமர்வுகளை நிர்வகிக்கவும்.")}
            </p>

            {/* Logout this device */}
            <button
              onClick={handleLogout}
              disabled={loading}
              className="w-full mb-3 px-4 py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white text-sm font-medium rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
            >
              🚪 {L("Logout This Device", "இந்த சாதனத்தில் வெளியேறு")}
              <span className="text-xs opacity-80">{L("(this device only)", "(இந்த சாதனம் மட்டும்)")}</span>
            </button>

            {/* Logout all devices */}
            <button
              onClick={handleLogoutAll}
              disabled={loading}
              className="w-full px-4 py-3 bg-red-500 hover:bg-red-600 disabled:bg-red-300 text-white text-sm font-medium rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
            >
              🔐 {L("Logout All Devices", "அனைத்து சாதனங்களிலும் வெளியேறு")}
              <span className="text-xs opacity-80">{L("(all devices)", "(அனைத்து சாதனங்கள்)")}</span>
            </button>

            <p className="text-xs text-gray-400 mt-4 text-center">
              ⚠️ {L(
                'Use "Logout All Devices" if you think someone else has access to your account',
                "உங்கள் கணக்கை வேறு யாரோ அணுகுகிறார்கள் என்று நினைத்தால் \"அனைத்து சாதனங்களிலும் வெளியேறு\" பயன்படுத்தவும்"
              )}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm p-5 border border-gray-100 dark:border-slate-700 mt-4 max-w-md">
            <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200 mb-3">
              🔐 {L("Login Info", "உள்நுழைவு தகவல்")}
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
              {L("Fingerprint login not available yet", "கைரேகை உள்நுழைவு தற்போது இல்லை")}
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              {L(
                "Fingerprint login will be added in the Android app",
                "Android app வரும்போது கைரேகை உள்நுழைவு சேர்க்கப்படும்"
              )}
            </p>
          </div>

        </div>
      </main>
    </div>
  );
}
