"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
// ✅ Shared singleton - NOT inline
import { supabase } from "../lib/supabase";
import toast from "react-hot-toast";
import { processTractorKeywords, type TractorKeywordResult } from "@/lib/tractorVoiceKeywords";
import { ActivityLog } from "@/lib/activityLog";

interface TractorVoiceBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  language: string;
}

type VoiceState = "idle" | "listening" | "processing" | "select_tractor" | "confirm" | "saving" | "saved";

interface Tractor {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  registration_number: string | null;
}

// Maintenance type labels
const MAINTENANCE_LABELS: Record<string, { en: string; ta: string }> = {
  gear_oil: { en: "Gear Oil Change", ta: "கியர் ஆயில் மாற்றம்" },
  hydraulic_oil: { en: "Hydraulic Oil Change", ta: "ஹைட்ராலிக் ஆயில் மாற்றம்" },
  battery: { en: "Battery Replacement", ta: "பேட்டரி மாற்றம்" },
  tyre: { en: "Tyre Replacement", ta: "டயர் மாற்றம்" },
  repair: { en: "Miscellaneous Repair", ta: "இதர பழுதுபார்ப்பு" },
};

// Sub-types offered in the maintenance picker — engine_oil is deliberately
// excluded here since it's its own top-level entry_type (with its own tab/
// table), not one of the MachineryRecordSection maintenance sections.
const MAINTENANCE_PICKER_KEYS = ["gear_oil", "hydraulic_oil", "battery", "tyre", "repair"];

// Purpose labels
const PURPOSE_LABELS: Record<string, { en: string; ta: string }> = {
  ploughing: { en: "Ploughing", ta: "உழவு" },
  transport: { en: "Transport", ta: "போக்குவரத்து" },
  levelling: { en: "Levelling", ta: "சமன் செய்தல்" },
  spraying: { en: "Spraying", ta: "தெளிப்பு" },
  harvesting: { en: "Harvesting", ta: "அறுவடை" },
  rotavating: { en: "Rotavating", ta: "ரோட்டவேட்டர்" },
  other: { en: "Other", ta: "மற்றவை" },
};

export default function TractorVoiceBottomSheet({ isOpen, onClose, language }: TractorVoiceBottomSheetProps) {
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [finalTranscript, setFinalTranscript] = useState("");
  const [tractorResult, setTractorResult] = useState<TractorKeywordResult | null>(null);
  const [tractors, setTractors] = useState<Tractor[]>([]);
  const [selectedTractor, setSelectedTractor] = useState<Tractor | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [formData, setFormData] = useState<any>({});
  const [recordingTime, setRecordingTime] = useState(0);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const accTextRef = useRef("");

  const L = (en: string, ta: string) => (language === "ta" ? ta : en);

  const today = new Date().toISOString().split("T")[0];

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  const resetState = () => {
    setVoiceState("idle");
    setLiveTranscript("");
    setFinalTranscript("");
    setTractorResult(null);
    setTractors([]);
    setSelectedTractor(null);
    setFormData({});
    setRecordingTime(0);
    accTextRef.current = "";
    if (timerRef.current) clearInterval(timerRef.current);
  };

  useEffect(() => {
    if (!isOpen) {
      // Use microtask to avoid setState-in-effect lint error
      Promise.resolve().then(() => {
        stopListening();
        resetState();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const startListening = () => {
    if (!("webkitSpeechRecognition" in window) && !("SpeechRecognition" in window)) {
      toast.error(L("Use Chrome browser for voice", "Chrome browser பயன்படுத்தவும்"));
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
    const recognition = new SR();
    recognitionRef.current = recognition;
    accTextRef.current = "";

    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language === "ta" ? "ta-IN" : "en-IN";

    recognition.onstart = () => {
      setVoiceState("listening");
      setLiveTranscript("");
      setRecordingTime(0);
      timerRef.current = setInterval(() => setRecordingTime((p) => p + 1), 1000);
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          accTextRef.current += t + " ";
        } else {
          interim = t;
        }
      }
      setLiveTranscript((accTextRef.current + interim).trim());
    };

    recognition.onend = () => {
      if (timerRef.current) clearInterval(timerRef.current);
      const text = accTextRef.current.trim() || liveTranscript.trim();
      if (text) {
        setFinalTranscript(text);
        processTractorVoice(text);
      } else {
        setVoiceState("idle");
      }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onerror = (event: any) => {
      if (event.error === "no-speech") return;
      if (event.error !== "aborted") {
        if (timerRef.current) clearInterval(timerRef.current);
        setVoiceState("idle");
      }
    };

    recognition.start();
  };

  const processTractorVoice = async (text: string) => {
    setVoiceState("processing");

    // Keyword engine first
    const kwResult = processTractorKeywords(text);
    let result = kwResult;

    // Gemini fallback if low confidence
    if (kwResult.confidence < 60) {
      try {
        const response = await fetch("/api/tractor-voice-agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: text, language }),
        });
        const data = await response.json();
        if (data.success && data.result) {
          const g = data.result;
          result = {
            ...kwResult,
            entry_type: g.entry_type || kwResult.entry_type,
            maintenance_type: g.maintenance_type || kwResult.maintenance_type,
            date: g.date || kwResult.date,
            start_time: g.start_time || (kwResult.start_time?.includes("NaN") ? null : kwResult.start_time),
            end_time: g.end_time || (kwResult.end_time?.includes("NaN") ? null : kwResult.end_time),
            purpose: g.purpose || kwResult.purpose,
            litres: g.litres || kwResult.litres,
            amount: g.amount || kwResult.amount,
            oil_brand: g.oil_brand || kwResult.oil_brand,
            repair_type: g.repair_type || kwResult.repair_type,
            mechanic_name: g.mechanic_name || kwResult.mechanic_name,
            quantity: g.quantity || kwResult.quantity,
            tyre_type: g.tyre_type || kwResult.tyre_type,
            battery_brand: g.battery_brand || kwResult.battery_brand,
          };
        }
      } catch {
        // Use keyword result as fallback
      }
    }

    setTractorResult(result);
    await fetchTractors(result);
  };

  const fetchTractors = async (result: TractorKeywordResult) => {
    const { data } = await supabase
      .from("tractors")
      .select("id, name, brand, model, registration_number")
      .order("name", { ascending: true });

    if (!data || data.length === 0) {
      toast.error(L("No tractors found", "டிராக்டர் எதுவும் இல்லை"));
      setVoiceState("idle");
      return;
    }

    setTractors(data);

    // Auto-select if only one tractor
    if (data.length === 1) {
      setSelectedTractor(data[0]);
      setFormData({
        ...result,
        tractor_id: data[0].id,
      });
      setVoiceState("confirm");
    } else {
      setVoiceState("select_tractor");
    }
  };

  const handleTractorSelect = (tractor: Tractor) => {
    setSelectedTractor(tractor);
    setFormData({
      ...tractorResult,
      tractor_id: tractor.id,
    });
    setVoiceState("confirm");
  };

  // ── COMPUTE DURATION ──
  const computeDuration = (start: string, end: string): number => {
    if (!start || !end) return 0;
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    const startMins = sh * 60 + sm;
    const endMins = eh * 60 + em;
    return Math.max(0, (endMins - startMins) / 60);
  };

  const handleSave = async () => {
    if (!selectedTractor || !tractorResult) return;
    setVoiceState("saving");

    try {
      const type = tractorResult.entry_type;
      const fd = formData;
      const tractorId = selectedTractor.id;

      if (type === "usage") {
        await saveUsage(tractorId, fd);
      } else if (type === "diesel") {
        await saveDiesel(tractorId, fd);
      } else if (type === "engine_oil") {
        await saveEngineOil(tractorId, fd);
      } else if (type === "maintenance") {
        await saveMaintenance(tractorId, fd);
      }

      setVoiceState("saved");
      setTimeout(onClose, 2000);
    } catch {
      toast.error(L("Save failed. Try again.", "சேமிக்க முடியவில்லை."));
      setVoiceState("confirm");
    }
  };

  // ── SAVE USAGE ──
  // Matches UsageTab save() exactly:
  // tractor_usage table
  // date, start_time, end_time, duration_hours, purpose, notes
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saveUsage = async (tractorId: string, fd: any) => {
    const startTime = fd.start_time || "";
    const endTime = fd.end_time || "";

    if (!fd.date || !startTime || !endTime) {
      toast.error(L("Date, start and end time required", "தேதி, நேரம் தேவை"));
      setVoiceState("confirm");
      return;
    }

    const duration = computeDuration(startTime, endTime);

    if (duration <= 0) {
      toast.error(L("End time must be after start time", "முடிவு நேரம் தொடக்க நேரத்திற்கு பிறகு இருக்க வேண்டும்"));
      setVoiceState("confirm");
      return;
    }

    if (duration > 24) {
      toast.error(L("Duration cannot exceed 24 hours", "24 மணி நேரத்திற்கு மேல் இருக்க முடியாது"));
      setVoiceState("confirm");
      return;
    }

    const { error } = await supabase.from("tractor_usage").insert({
      tractor_id: tractorId,
      date: fd.date || today,
      start_time: startTime,
      end_time: endTime,
      duration_hours: duration,
      purpose: fd.purpose || null,
      notes: fd.notes || null,
    });

    if (error) throw error;

    await ActivityLog.added("Tractor Usage", `Voice: ${duration.toFixed(1)}hrs${fd.purpose ? ` - ${fd.purpose}` : ""}`);
    toast.success(L("✅ Usage saved!", "✅ பயன்பாடு சேமிக்கப்பட்டது!"));
  };

  // ── SAVE DIESEL ──
  // Matches DieselTab save() exactly:
  // tractor_diesel table
  // date, litres, amount, notes
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saveDiesel = async (tractorId: string, fd: any) => {
    if (!fd.date || !fd.litres || !fd.amount) {
      toast.error(L("Date, litres and amount required", "தேதி, லிட்டர், தொகை தேவை"));
      setVoiceState("confirm");
      return;
    }

    if (Number(fd.litres) <= 0) {
      toast.error(L("Litres must be greater than 0", "லிட்டர் 0-ஐ விட அதிகமாக இருக்க வேண்டும்"));
      setVoiceState("confirm");
      return;
    }

    const { error } = await supabase.from("tractor_diesel").insert({
      tractor_id: tractorId,
      date: fd.date || today,
      litres: parseFloat(fd.litres) || null,
      amount: parseFloat(fd.amount) || null,
      notes: fd.notes?.trim() || null,
    });

    if (error) throw error;

    await ActivityLog.added("Tractor Diesel", `Voice: ${fd.litres}L ₹${fd.amount}`);
    toast.success(L("✅ Diesel saved!", "✅ டீசல் சேமிக்கப்பட்டது!"));
  };

  // ── SAVE ENGINE OIL ──
  // Matches EngineOilTab save() exactly:
  // tractor_engine_oil table
  // date, oil_brand, amount, hours_at_service, notes
  // NOTE: hours_at_service uses live totalHours from DB
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saveEngineOil = async (tractorId: string, fd: any) => {
    if (!fd.date || !fd.amount) {
      toast.error(L("Date and amount required", "தேதி மற்றும் தொகை தேவை"));
      setVoiceState("confirm");
      return;
    }

    // Fetch current total hours (same as EngineOilTab does)
    const { data: usageData } = await supabase.from("tractor_usage").select("duration_hours").eq("tractor_id", tractorId);

    const totalHours = (usageData || []).reduce((sum, u) => sum + (Number(u.duration_hours) || 0), 0);

    const { error } = await supabase.from("tractor_engine_oil").insert({
      tractor_id: tractorId,
      date: fd.date || today,
      oil_brand: fd.oil_brand?.trim() || null,
      amount: parseFloat(fd.amount) || null,
      hours_at_service: totalHours,
      notes: fd.notes?.trim() || null,
    });

    if (error) throw error;

    await ActivityLog.added("Tractor Oil", `Voice: Engine oil ₹${fd.amount}${fd.oil_brand ? ` - ${fd.oil_brand}` : ""}`);
    toast.success(L("✅ Engine oil saved!", "✅ எஞ்சின் ஆயில் சேமிக்கப்பட்டது!"));
  };

  // ── SAVE MAINTENANCE ──
  // Matches MachineryRecordSection generic save() exactly
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saveMaintenance = async (tractorId: string, fd: any) => {
    const mType = fd.maintenance_type || "repair";

    const tableMap: Record<string, string> = {
      gear_oil: "tractor_gear_oil",
      hydraulic_oil: "tractor_hydraulic_oil",
      battery: "tractor_battery",
      tyre: "tractor_tyre",
      repair: "tractor_repairs",
    };

    const table = tableMap[mType];
    if (!table) throw new Error("Unknown maintenance type");

    if (!fd.date || !fd.amount) {
      toast.error(L("Date and amount required", "தேதி மற்றும் தொகை தேவை"));
      setVoiceState("confirm");
      return;
    }

    // Build payload based on type — matches MachineryRecordSection field
    // definitions exactly
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const payload: Record<string, any> = {
      tractor_id: tractorId,
      date: fd.date || today,
      amount: parseFloat(fd.amount) || null,
      notes: fd.notes?.trim() || null,
    };

    // Battery: add brand column
    if (mType === "battery") {
      payload.brand = fd.battery_brand?.trim() || null;
    }

    // Tyre: add type + quantity
    if (mType === "tyre") {
      payload.tyre_type = fd.tyre_type?.trim() || null;
      payload.quantity = parseInt(fd.quantity) || null;
    }

    // Repair: add repair_type + mechanic_name
    if (mType === "repair") {
      payload.repair_type = fd.repair_type?.trim() || null;
      payload.mechanic_name = fd.mechanic_name?.trim() || null;
    }

    const { error } = await supabase.from(table).insert(payload);

    if (error) throw error;

    const label = MAINTENANCE_LABELS[mType];
    await ActivityLog.added("Tractor Maintenance", `Voice: ${L(label?.en || mType, label?.ta || mType)} ₹${fd.amount}`);
    toast.success(L("✅ Maintenance saved!", "✅ பராமரிப்பு சேமிக்கப்பட்டது!"));
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const getEntryLabel = (type: string | null, mType: string | null) => {
    if (!type) return "";
    if (type === "usage") return L("Usage Hours", "பயன்பாட்டு நேரம்");
    if (type === "diesel") return L("Diesel", "டீசல்");
    if (type === "engine_oil") return L("Engine Oil", "எஞ்சின் ஆயில்");
    if (type === "maintenance" && mType) {
      const label = MAINTENANCE_LABELS[mType];
      if (label) return L(label.en, label.ta);
    }
    return L("Maintenance", "பராமரிப்பு");
  };

  // ── ENTRY-TYPE / MAINTENANCE-TYPE SWITCH (confirm screen) ──
  // handleSave reads tractorResult.entry_type (not formData), so switching
  // entry type must update tractorResult. saveMaintenance reads
  // fd.maintenance_type (formData), so that switch updates formData.
  const setEntryTypeVoice = (type: "usage" | "diesel" | "engine_oil" | "maintenance") => {
    setTractorResult((prev) => (prev ? { ...prev, entry_type: type } : prev));
    setFormData((prev: Record<string, unknown>) => ({ ...prev, entry_type: type }));
  };

  const setMaintenanceType = (mType: string) => {
    setFormData((prev: Record<string, unknown>) => ({ ...prev, maintenance_type: mType }));
  };

  const setField = (key: string, value: unknown) => {
    setFormData((prev: Record<string, unknown>) => ({ ...prev, [key]: value }));
  };

  const inputCls =
    "w-full text-sm border border-gray-200 dark:border-slate-600 rounded-xl px-3 py-2.5 bg-white dark:bg-slate-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-orange-500";

  const labelCls = "text-xs text-gray-500 dark:text-gray-400 mb-1 block";

  const pillCls = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-xs font-medium border transition ${
      active
        ? "bg-orange-600 border-orange-600 text-white"
        : "bg-gray-100 dark:bg-slate-700 border-transparent text-gray-600 dark:text-gray-400"
    }`;

  // ── DETAIL FIELDS (entry_type / maintenance_type specific) ──
  const renderDetailFields = () => {
    if (!tractorResult) return null;
    const entryType = tractorResult.entry_type;

    if (entryType === "usage") {
      const duration = computeDuration(formData.start_time || "", formData.end_time || "");
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Start Time", "தொடக்க நேரம்")}</label>
              <input
                type="time"
                value={formData.start_time || ""}
                onChange={(e) => setField("start_time", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("End Time", "முடிவு நேரம்")}</label>
              <input type="time" value={formData.end_time || ""} onChange={(e) => setField("end_time", e.target.value)} className={inputCls} />
            </div>
          </div>
          {duration > 0 && (
            <p className="text-xs font-mono text-gray-600 dark:text-gray-400">
              {L("Duration", "கால அளவு")}: {duration.toFixed(2)} {L("hrs", "மணி")}
            </p>
          )}
          <div>
            <label className={labelCls}>{L("Purpose", "நோக்கம்")}</label>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(PURPOSE_LABELS).map(([value, p]) => (
                <button key={value} onClick={() => setField("purpose", value)} className={pillCls((formData.purpose || "") === value)}>
                  {L(p.en, p.ta)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelCls}>{L("Notes", "குறிப்பு")}</label>
            <input type="text" value={formData.notes || ""} onChange={(e) => setField("notes", e.target.value)} className={inputCls} />
          </div>
        </div>
      );
    }

    if (entryType === "diesel") {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Litres", "லிட்டர்")}</label>
              <input
                type="number"
                min="0"
                value={formData.litres ?? ""}
                onChange={(e) => setField("litres", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Amount (₹)", "தொகை (₹)")}</label>
              <input
                type="number"
                min="0"
                value={formData.amount ?? ""}
                onChange={(e) => setField("amount", Number(e.target.value))}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>{L("Notes", "குறிப்பு")}</label>
            <input type="text" value={formData.notes || ""} onChange={(e) => setField("notes", e.target.value)} className={inputCls} />
          </div>
        </div>
      );
    }

    if (entryType === "engine_oil") {
      return (
        <div className="space-y-3">
          <div>
            <label className={labelCls}>{L("Oil Brand", "ஆயில் பிராண்ட்")}</label>
            <input type="text" value={formData.oil_brand || ""} onChange={(e) => setField("oil_brand", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>{L("Amount (₹)", "தொகை (₹)")}</label>
            <input
              type="number"
              min="0"
              value={formData.amount ?? ""}
              onChange={(e) => setField("amount", Number(e.target.value))}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>{L("Notes", "குறிப்பு")}</label>
            <input type="text" value={formData.notes || ""} onChange={(e) => setField("notes", e.target.value)} className={inputCls} />
          </div>
        </div>
      );
    }

    // entryType === "maintenance"
    const mType = formData.maintenance_type || "repair";
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>{L("Maintenance Type", "பராமரிப்பு வகை")}</label>
          <div className="flex flex-wrap gap-1.5">
            {MAINTENANCE_PICKER_KEYS.map((key) => (
              <button key={key} onClick={() => setMaintenanceType(key)} className={pillCls(mType === key)}>
                {L(MAINTENANCE_LABELS[key].en, MAINTENANCE_LABELS[key].ta)}
              </button>
            ))}
          </div>
        </div>

        {mType === "battery" && (
          <div>
            <label className={labelCls}>{L("Battery Brand", "பேட்டரி பிராண்ட்")}</label>
            <input
              type="text"
              value={formData.battery_brand || ""}
              onChange={(e) => setField("battery_brand", e.target.value)}
              className={inputCls}
            />
          </div>
        )}

        {mType === "tyre" && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Tyre Type", "டயர் வகை")}</label>
              <input type="text" value={formData.tyre_type || ""} onChange={(e) => setField("tyre_type", e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{L("Quantity", "எண்ணிக்கை")}</label>
              <input
                type="number"
                min="0"
                value={formData.quantity ?? ""}
                onChange={(e) => setField("quantity", Number(e.target.value))}
                className={inputCls}
              />
            </div>
          </div>
        )}

        {mType === "repair" && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Repair Type", "பழுது வகை")}</label>
              <input
                type="text"
                value={formData.repair_type || ""}
                onChange={(e) => setField("repair_type", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Mechanic Name", "மெக்கானிக் பெயர்")}</label>
              <input
                type="text"
                value={formData.mechanic_name || ""}
                onChange={(e) => setField("mechanic_name", e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        )}

        <div>
          <label className={labelCls}>{L("Amount (₹)", "தொகை (₹)")}</label>
          <input
            type="number"
            min="0"
            value={formData.amount ?? ""}
            onChange={(e) => setField("amount", Number(e.target.value))}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>{L("Notes", "குறிப்பு")}</label>
          <input type="text" value={formData.notes || ""} onChange={(e) => setField("notes", e.target.value)} className={inputCls} />
        </div>
      </div>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[80]"
          />

          {/* Bottom Sheet */}
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="fixed bottom-0 left-0 right-0 z-[81] bg-white dark:bg-slate-800 rounded-t-3xl shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-slate-600" />
            </div>

            <div className="px-5 pb-8 pt-2">
              {/* Header */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🚜</span>
                  <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                    {L("Tractor Voice Entry", "டிராக்டர் குரல் உள்ளீடு")}
                  </h3>
                </div>
                <button
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-700 flex items-center justify-center text-gray-500 text-sm active:scale-95"
                >
                  ✕
                </button>
              </div>

              <AnimatePresence mode="wait">
                {/* ── IDLE ── */}
                {voiceState === "idle" && (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="flex flex-col items-center gap-5"
                  >
                    <motion.button
                      onClick={startListening}
                      whileTap={{ scale: 0.93 }}
                      className="w-28 h-28 rounded-full bg-gradient-to-br from-orange-500 to-amber-600 shadow-xl flex items-center justify-center text-white text-5xl"
                    >
                      🎤
                    </motion.button>

                    <div className="text-center">
                      <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{L("Tap to speak", "பேச தட்டவும்")}</p>
                      <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                        {L("Tap STOP when done", "முடிந்ததும் STOP தட்டவும்")}
                      </p>
                    </div>

                    {/* Examples */}
                    <div className="w-full bg-gray-50 dark:bg-slate-700/50 rounded-2xl p-4">
                      <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-2">💡 {L("Try saying:", "இப்படி சொல்லுங்கள்:")}</p>
                      <div className="space-y-1.5">
                        {(language === "ta"
                          ? [
                              '"இன்று டிராக்டர் காலை 8 மணி முதல் மாலை 5 மணி வரை உழுதோம்"',
                              '"இன்று டீசல் 20 லிட்டர் 2000 ரூபாய்"',
                              '"கியர் ஆயில் மாற்றினோம் 500 ரூபாய்"',
                              '"பேட்டரி மாற்றினோம் Exide 2500 ரூபாய்"',
                              '"டயர் மாற்றினோம் 2 டயர் 8000 ரூபாய்"',
                            ]
                          : [
                              '"Tractor used today 8 AM to 5 PM for ploughing"',
                              '"Filled diesel 20 litres 2000 rupees today"',
                              '"Gear oil changed today 500 rupees"',
                              '"Battery replaced Exide 2500 rupees"',
                              '"Tyre replacement 2 tyres 8000 rupees"',
                            ]
                        ).map((ex, i) => (
                          <p key={i} className="text-xs text-gray-500 dark:text-gray-400 italic">
                            {ex}
                          </p>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ── LISTENING ── */}
                {voiceState === "listening" && (
                  <motion.div
                    key="listening"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center gap-4"
                  >
                    <div className="relative flex items-center justify-center w-36 h-36">
                      <motion.div
                        animate={{ scale: [1, 1.4, 1], opacity: [0.2, 0, 0.2] }}
                        transition={{ duration: 2, repeat: Infinity }}
                        className="absolute w-36 h-36 rounded-full bg-orange-400"
                      />
                      <motion.div
                        animate={{ scale: [1, 1.25, 1], opacity: [0.3, 0, 0.3] }}
                        transition={{ duration: 2, repeat: Infinity, delay: 0.3 }}
                        className="absolute w-28 h-28 rounded-full bg-orange-400"
                      />
                      <button
                        onClick={stopListening}
                        className="relative z-10 w-20 h-20 rounded-full bg-gradient-to-br from-red-500 to-red-600 shadow-xl flex flex-col items-center justify-center text-white active:scale-95"
                      >
                        <div className="w-5 h-5 rounded bg-white mb-1" />
                        <span className="text-xs font-bold">STOP</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <motion.div
                        animate={{ opacity: [1, 0.3, 1] }}
                        transition={{ duration: 1, repeat: Infinity }}
                        className="w-2 h-2 rounded-full bg-red-500"
                      />
                      <span className="text-sm font-mono text-gray-600 dark:text-gray-400">{formatTime(recordingTime)}</span>
                      <span className="text-xs text-orange-600 font-medium">{L("Listening...", "கேட்கிறோம்...")}</span>
                    </div>

                    <div className="w-full min-h-[60px] bg-orange-50 dark:bg-orange-900/20 rounded-2xl p-4 border border-orange-100 dark:border-orange-800/30">
                      {liveTranscript ? (
                        <p className="text-sm text-orange-800 dark:text-orange-300 italic">&quot;{liveTranscript}&quot;</p>
                      ) : (
                        <p className="text-sm text-orange-400 text-center">{L("Speak about tractor...", "டிராக்டர் பற்றி பேசுங்கள்...")}</p>
                      )}
                    </div>

                    <p className="text-xs text-gray-400 text-center">{L("Tap red STOP when done", "முடிந்ததும் சிவப்பு STOP தட்டவும்")}</p>
                  </motion.div>
                )}

                {/* ── PROCESSING ── */}
                {voiceState === "processing" && (
                  <motion.div
                    key="processing"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center gap-4 py-8"
                  >
                    <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} className="text-5xl">
                      🚜
                    </motion.div>
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{L("Understanding...", "புரிந்துகொள்கிறோம்...")}</p>
                    {finalTranscript && (
                      <div className="w-full bg-gray-50 dark:bg-slate-700/50 rounded-xl p-3">
                        <p className="text-xs text-gray-500 italic text-center">&quot;{finalTranscript}&quot;</p>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* ── SELECT TRACTOR ── */}
                {voiceState === "select_tractor" && (
                  <motion.div key="select" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                    {tractorResult && (
                      <div className="bg-orange-50 dark:bg-orange-900/20 rounded-xl p-3 border border-orange-100 dark:border-orange-800/30">
                        <p className="text-xs text-orange-700 dark:text-orange-400 font-medium mb-1">{L("I understood:", "புரிந்தது:")}</p>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-400 px-2 py-0.5 rounded-full">
                            {getEntryLabel(tractorResult.entry_type, tractorResult.maintenance_type)}
                          </span>
                          {tractorResult.amount > 0 && (
                            <span className="text-xs bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 px-2 py-0.5 rounded-full">
                              ₹{tractorResult.amount}
                            </span>
                          )}
                          {tractorResult.litres > 0 && (
                            <span className="text-xs bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 px-2 py-0.5 rounded-full">
                              {tractorResult.litres}L
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{L("Which tractor?", "எந்த டிராக்டர்?")}</p>
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {tractors.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => handleTractorSelect(t)}
                          className="w-full text-left bg-gray-50 dark:bg-slate-700/50 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-xl p-3 transition-colors"
                        >
                          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">🚜 {t.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            {[t.brand, t.model].filter(Boolean).join(" ") || "—"}
                            {t.registration_number ? ` · ${t.registration_number}` : ""}
                          </p>
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={resetState}
                      className="w-full py-2.5 rounded-xl bg-gray-100 dark:bg-slate-700 text-sm font-medium text-gray-600 dark:text-gray-400"
                    >
                      🔄 {L("Try Again", "மீண்டும்")}
                    </button>
                  </motion.div>
                )}

                {/* ── CONFIRM ── */}
                {voiceState === "confirm" && tractorResult && selectedTractor && (
                  <motion.div key="confirm" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                    {finalTranscript && (
                      <div className="bg-gray-50 dark:bg-slate-700/30 rounded-xl px-3 py-2">
                        <p className="text-xs text-gray-400 mb-0.5">{L("You said:", "நீங்கள் சொன்னது:")}</p>
                        <p className="text-xs text-gray-600 dark:text-gray-300 italic">&quot;{finalTranscript}&quot;</p>
                      </div>
                    )}

                    <div className="bg-orange-50 dark:bg-orange-900/20 rounded-xl px-3 py-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                        🚜 {selectedTractor.name}
                        {selectedTractor.registration_number ? ` · ${selectedTractor.registration_number}` : ""}
                      </span>
                      <span className="text-xs text-orange-700 dark:text-orange-400 font-medium">
                        {getEntryLabel(tractorResult.entry_type, formData.maintenance_type)}
                      </span>
                    </div>

                    {/* Entry type */}
                    <div>
                      <label className={labelCls}>{L("Type", "வகை")}</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { key: "usage", icon: "⏱️", en: "Usage Hours", ta: "பயன்பாட்டு நேரம்" },
                            { key: "diesel", icon: "⛽", en: "Diesel", ta: "டீசல்" },
                            { key: "engine_oil", icon: "🛢️", en: "Engine Oil", ta: "எஞ்சின் ஆயில்" },
                            { key: "maintenance", icon: "🔧", en: "Maintenance", ta: "பராமரிப்பு" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.key}
                            onClick={() => setEntryTypeVoice(opt.key)}
                            className={`py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1 transition-all active:scale-95 ${
                              tractorResult.entry_type === opt.key
                                ? "bg-orange-600 text-white"
                                : "bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-400"
                            }`}
                          >
                            {opt.icon}
                            {L(opt.en, opt.ta)}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Date */}
                    <div>
                      <label className={labelCls}>{L("Date", "தேதி")}</label>
                      <input
                        type="date"
                        max={today}
                        value={formData.date || today}
                        onChange={(e) => setField("date", e.target.value)}
                        className={inputCls}
                      />
                    </div>

                    {renderDetailFields()}

                    {/* Action buttons */}
                    <div className="flex gap-3 pt-1">
                      <button
                        onClick={resetState}
                        className="flex-1 py-3 rounded-xl bg-gray-100 dark:bg-slate-700 text-sm font-medium text-gray-600 dark:text-gray-400"
                      >
                        🔄 {L("Try Again", "மீண்டும்")}
                      </button>
                      <button onClick={handleSave} className="flex-1 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium">
                        ✅ {L("Save", "சேமி")}
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* ── SAVING ── */}
                {voiceState === "saving" && (
                  <motion.div key="saving" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-4 py-8">
                    <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} className="text-4xl">
                      🚜
                    </motion.div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400">{L("Saving...", "சேமிக்கிறோம்...")}</p>
                  </motion.div>
                )}

                {/* ── SAVED ── */}
                {voiceState === "saved" && (
                  <motion.div
                    key="saved"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center gap-4 py-8"
                  >
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 200, damping: 15 }}
                      className="w-20 h-20 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center"
                    >
                      <motion.svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                        <motion.path
                          d="M8 20 L16 28 L32 12"
                          stroke="#16a34a"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.6, ease: "easeOut" }}
                        />
                      </motion.svg>
                    </motion.div>
                    <p className="text-sm font-semibold text-green-700 dark:text-green-400">{L("Saved!", "சேமிக்கப்பட்டது!")}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
