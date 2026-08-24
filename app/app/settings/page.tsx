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
    totalRecords: number;
    breakdown: { label: string; labelTa: string; count: number; icon: string }[];
    loading: boolean;
    error: boolean;
  }>({
    totalRecords: 0,
    breakdown: [],
    loading: false,
    error: false,
  });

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

      const counts = await Promise.all(
        tables.map(async (t) => {
          // Supabase resolves failures as { error } rather than throwing —
          // surface it so a genuine failure reaches the catch block below
          // instead of silently reporting "0 records".
          const { count, error } = await supabase.from(t.table).select("*", { count: "exact", head: true });
          if (error) throw error;
          return { label: t.label, labelTa: t.labelTa, icon: t.icon, count: count || 0 };
        })
      );

      const totalRecords = counts.reduce((sum, c) => sum + c.count, 0);

      setDbStats({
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
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200">
                🗄️ {L("Database Usage", "தரவுத்தள பயன்பாடு")}
              </h2>
              <button
                onClick={fetchDbStats}
                disabled={dbStats.loading}
                className="text-xs text-primary hover:underline disabled:opacity-50"
              >
                {dbStats.loading ? L("Loading...", "ஏற்றுகிறோம்...") : L("Refresh", "புதுப்பி")}
              </button>
            </div>

            {/* Supabase free tier info */}
            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl px-3 py-2 mb-3">
              <p className="text-xs text-blue-700 dark:text-blue-400">
                ℹ️ {L("Supabase free tier: 500MB database limit", "Supabase இலவச திட்டம்: 500MB தரவுத்தள வரம்பு")}
              </p>
            </div>

            {dbStats.error ? (
              <p className="text-xs text-red-500 text-center py-4">
                {L("Failed to load stats", "புள்ளிவிவரம் ஏற்றவில்லை")}
              </p>
            ) : dbStats.loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-8 bg-gray-100 dark:bg-slate-700 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : (
              <>
                {/* Total records summary */}
                <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-3 mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {L("Total Records", "மொத்த பதிவுகள்")}
                    </p>
                    <p className="text-2xl font-bold text-green-700 dark:text-green-400">
                      {dbStats.totalRecords.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="text-4xl">📊</div>
                </div>

                {/* Breakdown by table */}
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
                          {/* Mini bar */}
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

                  {/* Zero records hint */}
                  {dbStats.breakdown.every((b) => b.count === 0) && (
                    <p className="text-xs text-gray-400 text-center py-4">
                      {L("No records found", "பதிவுகள் இல்லை")}
                    </p>
                  )}
                </div>

                {/* Helpful note */}
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-3 text-center">
                  {L("Check Supabase dashboard for exact storage size", "சரியான சேமிப்பு அளவுக்கு Supabase dashboard பார்க்கவும்")}
                </p>
              </>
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
