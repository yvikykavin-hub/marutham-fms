"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
// ✅ Use shared singleton
import { supabase } from "../lib/supabase";
import toast from "react-hot-toast";
import { processCropKeywords, type CropKeywordResult } from "@/lib/cropVoiceKeywords";
import { ActivityLog, type ActivityContext } from "@/lib/activityLog";

interface CropVoiceBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  language: string;
}

type VoiceState =
  | "idle"
  | "listening"
  | "processing"
  | "select_cultivation"
  | "confirm"
  | "saving"
  | "saved";

interface Cultivation {
  id: string;
  crop_type: string;
  farm_id: string;
  farm_name: string;
  variety_name: string | null;
  area: number | null;
  start_date: string | null;
}

// Supabase returns errors instead of throwing. Surface them so handleSave's
// catch shows "Save failed" and no success toast / activity row is written
// for an insert that never happened.
function ok<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw new Error(res.error.message);
  return res;
}

const voiceLogContext = (cultivation: Cultivation): ActivityContext => ({
  farmId: cultivation.farm_id,
  cultivationId: cultivation.id,
  cropType: cultivation.crop_type,
  farmName: cultivation.farm_name,
  cropName: CROP_LABELS[cultivation.crop_type]?.en ?? cultivation.crop_type,
});

const CROP_LABELS: Record<string, { en: string; ta: string; emoji: string }> = {
  coconut: { en: "Coconut", ta: "தேங்காய்", emoji: "🥥" },
  sugarcane: { en: "Sugarcane", ta: "கரும்பு", emoji: "🎋" },
  turmeric: { en: "Turmeric", ta: "மஞ்சள்", emoji: "🟡" },
  ellu: { en: "Ellu", ta: "எள்ளு", emoji: "🌿" },
  kuchi_kilangu: { en: "Kuchi Kilangu", ta: "குச்சிக்கிழங்கு", emoji: "🥔" },
  onion: { en: "Onion", ta: "வெங்காயம்", emoji: "🧅" },
  fodder_corn: { en: "Fodder Corn", ta: "சோளம்", emoji: "🌽" },
  nell: { en: "Nell (Rice)", ta: "நெல்", emoji: "🌾" },
  groundnut: { en: "Groundnut", ta: "நிலக்கடலை", emoji: "🥜" },
};

const TURMERIC_SUB_LABELS: Record<string, { en: string; ta: string }> = {
  A1: { en: "Land Preparation", ta: "நிலம் தயாரிப்பு" },
  A2: { en: "Drip Irrigation", ta: "சொட்டு நீர்" },
  A3: { en: "Seed Rhizomes", ta: "விதை கிழங்கு" },
  A4: { en: "Fertilizer", ta: "உரம்" },
  A5: { en: "Weeding", ta: "களை அகற்றல்" },
  B1: { en: "Leaf Removal", ta: "இலை எடுத்தல்" },
  B2: { en: "Harvesting", ta: "அறுவடை" },
  B3: { en: "Boiling", ta: "கொதிக்க வைத்தல்" },
  B4: { en: "Drying", ta: "உலர்த்துதல்" },
  B5: { en: "Polishing", ta: "பாலிஷ்" },
  B6: { en: "Packing", ta: "பேக்கிங்" },
  B7: { en: "Transportation", ta: "போக்குவரத்து" },
};

// Generic expense categories — matches expense_records.category's DB check
// constraint, same list crops/[id]/page.tsx's manual expense form uses.
const EXPENSE_CATEGORY_OPTIONS = [
  { value: "seeds", en: "Seeds", ta: "விதைகள்" },
  { value: "fertilizer", en: "Fertilizer", ta: "உரம்" },
  { value: "labour", en: "Labour", ta: "கூலி" },
  { value: "land_preparation", en: "Land Preparation", ta: "நில தயாரிப்பு" },
  { value: "irrigation", en: "Irrigation", ta: "நீர்ப்பாசனம்" },
  { value: "transport", en: "Transport", ta: "போக்குவரத்து" },
  { value: "machinery_repair", en: "Machinery Repair", ta: "இயந்திர பழுது" },
  { value: "miscellaneous", en: "Miscellaneous", ta: "இதர செலவு" },
];

// Nell expense sub-types — matches RICE_EXPENSE_TYPES on crops/[id]/page.tsx.
const NELL_EXPENSE_OPTIONS = [
  { value: "land_preparation", en: "Land Preparation", ta: "நிலம் தயாரிப்பு" },
  { value: "seed_expense", en: "Seed Expense", ta: "விதை செலவு" },
  { value: "nursery", en: "Nursery Preparation", ta: "நாற்றங்கால்" },
  { value: "transplantation", en: "Transplantation Labor", ta: "நடவு கூலி" },
  { value: "weed_removal", en: "Weed Removal", ta: "களை எடுத்தல்" },
  { value: "harvesting", en: "Harvesting Expense", ta: "அறுவடை செலவு" },
  { value: "straw_rolling", en: "Straw Rolling Labor", ta: "வைக்கோல் சுருட்டு" },
  { value: "straw_transport", en: "Straw Transportation", ta: "வைக்கோல் போக்குவரத்து" },
  { value: "straw_arrangement", en: "Straw Arrangement Labor", ta: "வைக்கோல் அடுக்கு" },
  { value: "transportation", en: "Transportation", ta: "போக்குவரத்து" },
  { value: "misc_labor", en: "Miscellaneous Labor", ta: "இதர கூலி" },
];

// Groundnut expense sub-types — matches GROUNDNUT_EXPENSE_TYPES on crops/[id]/page.tsx.
const GROUNDNUT_EXPENSE_OPTIONS = [
  { value: "land_preparation", en: "Land Preparation", ta: "நிலம் தயாரிப்பு" },
  { value: "drip_irrigation_repair", en: "Drip Irrigation Repair", ta: "சொட்டு நீர் பழுது" },
  { value: "seed_purchase", en: "Seed Purchase", ta: "விதை வாங்குதல்" },
  { value: "weed_removal", en: "Weed Removal", ta: "களை எடுத்தல்" },
  { value: "fertilizer", en: "Fertilizer", ta: "உரம்" },
  { value: "harvesting", en: "Groundnut Harvesting", ta: "கடலை அறுவடை" },
  { value: "drying_bagging", en: "Drying & Bagging", ta: "உலர்த்துதல் & பையில் அடைத்தல்" },
  { value: "dry_leaf_rolling", en: "Dry Leaf Rolling", ta: "உலர் இலை சுருட்டுதல்" },
];

const TURMERIC_COMMON_KEYS = ["A1", "A2", "A3", "A4", "A5"];
const TURMERIC_SPECIFIC_KEYS = ["B1", "B2", "B3", "B4", "B5", "B6", "B7"];

const UNIT_OPTIONS = ["kg", "ton", "nos", "litre", "bags"];

export default function CropVoiceBottomSheet({ isOpen, onClose, language }: CropVoiceBottomSheetProps) {
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [finalTranscript, setFinalTranscript] = useState("");
  const [cropResult, setCropResult] = useState<CropKeywordResult | null>(null);
  const [cultivations, setCultivations] = useState<Cultivation[]>([]);
  const [selectedCultivation, setSelectedCultivation] = useState<Cultivation | null>(null);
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
    setCropResult(null);
    setCultivations([]);
    setSelectedCultivation(null);
    setFormData({});
    setRecordingTime(0);
    accTextRef.current = "";
    if (timerRef.current) clearInterval(timerRef.current);
  };

  useEffect(() => {
    if (!isOpen) {
      // Deferred via microtask rather than called synchronously in the effect body —
      // avoids the cascading-render lint warning while still resetting before paint.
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
        processCropVoice(text);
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

  const processCropVoice = async (text: string) => {
    setVoiceState("processing");

    // Try keyword engine first
    const kwResult = processCropKeywords(text);
    let result = kwResult;

    // Gemini fallback if low confidence
    if (kwResult.confidence < 60) {
      try {
        const response = await fetch("/api/crop-voice-agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: text, language }),
        });
        const data = await response.json();
        if (data.success && data.result) {
          const g = data.result;
          result = {
            ...kwResult,
            crop_type: g.crop_type || kwResult.crop_type,
            entry_type: g.entry_type || kwResult.entry_type,
            sub_type: g.sub_type || kwResult.sub_type,
            date: g.date || kwResult.date,
            amount: g.amount || kwResult.amount,
            quantity: g.quantity || kwResult.quantity,
            rate_per_unit: g.rate_per_unit || kwResult.rate_per_unit,
            buyer_name: g.buyer_name || kwResult.buyer_name,
            expense_category: g.expense_category || kwResult.expense_category,
            fertilizer_name: g.fertilizer_name || kwResult.fertilizer_name,
            ...g,
          };
        }
      } catch {
        // Use keyword result as fallback
      }
    }

    setCropResult(result);

    if (!result.crop_type) {
      setFormData({
        crop_type: "coconut",
        entry_type: "expense",
        date: today,
        amount: 0,
      });
      setVoiceState("confirm");
      return;
    }

    await fetchCultivations(result.crop_type, result);
  };

  const fetchCultivations = async (cropType: string, result: CropKeywordResult) => {
    const { data: cultivationData } = await supabase
      .from("cultivations")
      .select("id, crop_type, farm_id, variety_name, area, start_date")
      .eq("crop_type", cropType)
      .is("end_date", null)
      .order("start_date", { ascending: false });

    if (!cultivationData || cultivationData.length === 0) {
      toast.error(
        L(`No active ${cropType} cultivation`, `செயலில் உள்ள ${cropType} பயிர் இல்லை`)
      );
      setVoiceState("idle");
      return;
    }

    // Fetch farm names
    const farmIds = [...new Set(cultivationData.map((c) => c.farm_id))];
    const { data: farms } = await supabase.from("farms").select("id, name").in("id", farmIds);

    const farmMap = new Map((farms || []).map((f) => [f.id, f.name]));

    const withFarms = cultivationData.map((c) => ({
      ...c,
      farm_name: farmMap.get(c.farm_id) || "Unknown Farm",
    }));

    setCultivations(withFarms);

    if (withFarms.length === 1) {
      setSelectedCultivation(withFarms[0]);
      setFormData({
        ...result,
        cultivation_id: withFarms[0].id,
        farm_id: withFarms[0].farm_id,
        crop_type: withFarms[0].crop_type,
      });
      setVoiceState("confirm");
    } else {
      setVoiceState("select_cultivation");
    }
  };

  const handleCultivationSelect = (c: Cultivation) => {
    setSelectedCultivation(c);
    setFormData({
      ...cropResult,
      cultivation_id: c.id,
      farm_id: c.farm_id,
      crop_type: c.crop_type,
    });
    setVoiceState("confirm");
  };

  // Used only from the "couldn't detect a crop" fallback confirm screen —
  // lets the user pick a crop manually instead of being stuck with no way
  // to proceed, then continues into the normal cultivation-selection flow.
  const handleManualCropPick = async (cropValue: string) => {
    const base: CropKeywordResult =
      cropResult || {
        crop_type: null,
        entry_type: "expense",
        sub_type: null,
        date: today,
        amount: 0,
        quantity: 0,
        unit: "kg",
        rate_per_unit: 0,
        buyer_name: "",
        expense_category: "miscellaneous",
        fertilizer_name: "",
        crop_month: 0,
        growth_stage: "",
        quantity_unit: "kg",
        number_of_rolls: 0,
        rate_per_roll: 0,
        confidence: 0,
        missing: [],
      };
    const updated: CropKeywordResult = { ...base, crop_type: cropValue };
    setCropResult(updated);
    setVoiceState("processing");
    await fetchCultivations(cropValue, updated);
  };

  const handleSave = async () => {
    if (!selectedCultivation || !cropResult) return;
    setVoiceState("saving");

    try {
      const crop = selectedCultivation.crop_type;
      const entry = cropResult.entry_type;

      if (entry === "income") {
        await saveCropIncome(crop, formData, selectedCultivation);
      } else if (entry === "fertilizer" || entry === "weed") {
        await saveCropActivity(crop, entry, formData, selectedCultivation);
      } else {
        await saveCropExpense(crop, formData, selectedCultivation);
      }

      setVoiceState("saved");
      setTimeout(onClose, 2000);
    } catch (err) {
      console.error("Crop voice save failed:", err);
      toast.error(L("Save failed. Try again.", "சேமிக்க முடியவில்லை."));
      setVoiceState("confirm");
    }
  };

  // ── SAVE INCOME ──
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saveCropIncome = async (crop: string, fd: any, cultivation: Cultivation) => {
    const id = cultivation.id;
    const farmId = cultivation.farm_id;

    if (crop === "coconut") {
      const s = Number(fd.small_coconuts) || 0;
      const l = Number(fd.large_coconuts) || 0;
      const sp = Number(fd.small_price) || 0;
      const lp = Number(fd.large_price) || 0;
      const total = s + l;
      const before = s * sp + l * lp;
      const deduction = Math.floor(total / 100) * 5;
      const avg = total > 0 ? before / total : 0;
      const net = before - deduction * avg;

      ok(await supabase.from("income_records").insert({
        cultivation_id: id,
        farm_id: farmId,
        income_date: fd.date || today,
        category: "crop_sale",
        amount: net,
        quantity: total,
        unit: "nos",
        price_per_unit: avg,
        buyer_name: fd.buyer_name || null,
        small_coconuts: s,
        large_coconuts: l,
        small_price: sp,
        large_price: lp,
        dealer_deduction: deduction,
        notes: "Voice entry",
      }));
    } else if (crop === "sugarcane") {
      const qty = Number(fd.quantity_tons) || Number(fd.quantity) || 0;
      const rate = Number(fd.rate_per_ton) || Number(fd.rate_per_unit) || 0;
      ok(await supabase.from("income_records").insert({
        cultivation_id: id,
        farm_id: farmId,
        income_date: fd.date || today,
        category: "crop_sale",
        buyer_name: fd.buyer_name || null,
        quantity_tons: qty,
        rate_per_ton: rate,
        amount: qty * rate || Number(fd.amount),
      }));
    } else if (crop === "turmeric") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rows: any[] = [];
      const bq = Number(fd.bulb_qty) || 0;
      const fq = Number(fd.finger_qty) || 0;
      const bp = Number(fd.bulb_price) || 0;
      const fp = Number(fd.finger_price) || 0;

      if (bq > 0)
        rows.push({
          cultivation_id: id,
          farm_id: farmId,
          income_date: fd.date || today,
          category: "crop_sale",
          stage: "turmeric_sale",
          turmeric_type: "bulb",
          quantity: bq,
          unit: fd.unit || "kg",
          price_per_unit: bp,
          amount: bq * bp,
          market_name: fd.market_name || null,
          buyer_name: fd.buyer_name || null,
          notes: "Voice entry",
        });
      if (fq > 0)
        rows.push({
          cultivation_id: id,
          farm_id: farmId,
          income_date: fd.date || today,
          category: "crop_sale",
          stage: "turmeric_sale",
          turmeric_type: "finger",
          quantity: fq,
          unit: fd.unit || "kg",
          price_per_unit: fp,
          amount: fq * fp,
          market_name: fd.market_name || null,
          buyer_name: fd.buyer_name || null,
          notes: "Voice entry",
        });
      if (rows.length === 0)
        rows.push({
          cultivation_id: id,
          farm_id: farmId,
          income_date: fd.date || today,
          category: "crop_sale",
          stage: "turmeric_sale",
          amount: Number(fd.amount) || 0,
          notes: "Voice entry",
        });

      ok(await supabase.from("income_records").insert(rows));
    } else if (crop === "nell") {
      const qty = Number(fd.quantity) || 0;
      const rate = Number(fd.rate_per_unit) || 0;
      ok(await supabase.from("rice_income").insert({
        cultivation_id: id,
        date: fd.date || today,
        market_name: fd.market_name || null,
        quantity_sold: qty,
        unit: fd.unit || "kg",
        rate_per_unit: rate,
        total_amount: qty * rate || Number(fd.amount),
        notes: "Voice entry",
      }));
    } else if (crop === "groundnut") {
      const qty = Number(fd.quantity) || 0;
      const rate = Number(fd.rate_per_unit) || 0;
      const unit = fd.quantity_unit || "kg";
      ok(await supabase.from("groundnut_income").insert({
        cultivation_id: id,
        harvest_date: fd.date || today,
        quantity_kg: unit === "kg" ? qty : qty * 1000,
        quantity_ton: unit === "ton" ? qty : qty / 1000,
        quantity_unit: unit,
        rate_per_unit: rate,
        total_amount: qty * rate || Number(fd.amount),
        buyer_name: fd.buyer_name || null,
        market_details: fd.market_name || null,
        notes: "Voice entry",
      }));
    } else {
      // Generic: ellu, kuchi_kilangu, onion, fodder_corn
      const qty = Number(fd.quantity) || 0;
      const rate = Number(fd.rate_per_unit) || 0;

      if (crop === "fodder_corn") {
        const { data: h } = await supabase.from("harvest_records").select("id").eq("cultivation_id", id);
        const cut = (h?.length || 0) + 1;
        ok(await supabase.from("harvest_records").insert({
          cultivation_id: id,
          harvest_date: fd.date || today,
          yield_quantity: qty,
          yield_unit: fd.unit || "kg",
          cutting_number: cut,
          notes: "Voice entry",
        }));
      }

      ok(await supabase.from("income_records").insert({
        cultivation_id: id,
        farm_id: farmId,
        income_date: fd.date || today,
        category: "crop_sale",
        amount: qty * rate || Number(fd.amount),
        quantity: qty,
        unit: fd.unit || "kg",
        price_per_unit: rate,
        buyer_name: fd.buyer_name || null,
        notes: "Voice entry",
      }));
    }

    await ActivityLog.added("Income", `Voice: ${crop} income ₹${fd.amount}`, voiceLogContext(cultivation));
    toast.success(L("✅ Income saved!", "✅ வருமானம் சேமிக்கப்பட்டது!"));
  };

  // ── SAVE EXPENSE ──
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saveCropExpense = async (crop: string, fd: any, cultivation: Cultivation) => {
    const id = cultivation.id;
    const farmId = cultivation.farm_id;

    if (crop === "groundnut") {
      const sub = fd.sub_type || "land_preparation";
      let amount = Number(fd.amount) || 0;
      if (sub === "dry_leaf_rolling") {
        amount = Number(fd.number_of_rolls) * Number(fd.rate_per_roll);
      } else if (sub === "seed_purchase") {
        amount = Number(fd.quantity) * Number(fd.rate_per_unit);
      }
      ok(await supabase.from("groundnut_expenses").insert({
        cultivation_id: id,
        expense_date: fd.date || today,
        expense_type: sub,
        quantity: Number(fd.quantity) || null,
        quantity_unit: sub === "seed_purchase" ? "kg" : null,
        rate: Number(fd.rate_per_unit) || null,
        amount,
        number_of_rolls: sub === "dry_leaf_rolling" ? Number(fd.number_of_rolls) || null : null,
        rate_per_roll: sub === "dry_leaf_rolling" ? Number(fd.rate_per_roll) || null : null,
        notes: "Voice entry",
      }));
    } else if (crop === "nell") {
      const typeMap: Record<string, string> = {
        land_preparation: "land_preparation",
        seed_expense: "seeds",
        nursery: "labour",
        transplantation: "labour",
        weed_removal: "labour",
        harvesting: "machinery_repair",
        straw_rolling: "miscellaneous",
        straw_transport: "miscellaneous",
        straw_arrangement: "miscellaneous",
        transportation: "transport",
        misc_labor: "miscellaneous",
      };
      const stage = fd.sub_type || "misc_labor";
      ok(await supabase.from("expense_records").insert({
        cultivation_id: id,
        farm_id: farmId,
        expense_date: fd.date || today,
        category: typeMap[stage] || "miscellaneous",
        stage,
        amount: Number(fd.amount) || 0,
        notes: "Voice entry",
      }));
    } else if (crop === "turmeric") {
      const subKey = fd.sub_type || "A1";
      const subLabel = TURMERIC_SUB_LABELS[subKey];
      const catMap: Record<string, string> = {
        A1: "land_preparation",
        A2: "irrigation",
        A3: "seeds",
        B1: "labour",
        B2: "labour",
        B3: "miscellaneous",
        B4: "miscellaneous",
        B5: "miscellaneous",
        B6: "miscellaneous",
        B7: "transport",
      };
      const stageMap: Record<string, string> = {
        A1: "land_preparation",
        A2: "drip_irrigation",
        A3: "seed_purchase",
        B1: "leaf_removal",
        B2: "harvesting",
        B3: "boiling",
        B4: "drying",
        B5: "polishing",
        B6: "packing",
        B7: "transportation",
      };

      let amount = Number(fd.amount) || 0;
      if (subKey === "A3") {
        amount = Number(fd.quantity) * Number(fd.rate_per_unit) || amount;
      } else if (subKey === "B1") {
        amount = Number(fd.workers_count) * Number(fd.cost_per_worker) || amount;
      } else if (subKey === "B2") {
        amount = Number(fd.workers_count) * Number(fd.cost_per_worker) + Number(fd.other_costs || 0) || amount;
      } else if (subKey === "B5") {
        amount = Number(fd.polishing_cost) + Number(fd.labour_cost || 0) || amount;
      } else if (subKey === "B6") {
        amount = Number(fd.packing_material_cost) + Number(fd.labour_cost || 0) || amount;
      } else if (subKey === "B7") {
        amount = Number(fd.loading_cost || 0) + Number(fd.transport_cost || 0) || amount;
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const extra: Record<string, any> = {};
      if (subKey === "B3") {
        extra.bulb_drums = Number(fd.bulb_drums) || null;
        extra.finger_drums = Number(fd.finger_drums) || null;
      } else if (subKey === "B4") {
        extra.drying_days = Number(fd.drying_days) || null;
      } else if (subKey === "B6") {
        extra.bulb_bags = Number(fd.bulb_bags) || null;
        extra.finger_bags = Number(fd.finger_bags) || null;
      } else if (subKey === "B7") {
        extra.loading_cost = Number(fd.loading_cost) || null;
      }

      ok(await supabase.from("expense_records").insert({
        cultivation_id: id,
        farm_id: farmId,
        expense_date: fd.date || today,
        category: catMap[subKey] || "miscellaneous",
        stage: stageMap[subKey] || subKey.toLowerCase(),
        description: subLabel ? L(subLabel.en, subLabel.ta) : null,
        amount,
        notes: "Voice entry",
        ...extra,
      }));
    } else {
      // Generic for other crops
      ok(await supabase.from("expense_records").insert({
        cultivation_id: id,
        farm_id: farmId,
        expense_date: fd.date || today,
        category: fd.expense_category || "miscellaneous",
        description: fd.description || null,
        vendor_name: fd.vendor_name || null,
        amount: Number(fd.amount) || 0,
        notes: "Voice entry",
      }));
    }

    await ActivityLog.added("Expense", `Voice: ${crop} expense ₹${fd.amount}`, voiceLogContext(cultivation));
    toast.success(L("✅ Expense saved!", "✅ செலவு சேமிக்கப்பட்டது!"));
  };

  // ── SAVE ACTIVITY ──
  const saveCropActivity = async (
    crop: string,
    entryType: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    fd: any,
    cultivation: Cultivation
  ) => {
    const id = cultivation.id;
    const farmId = cultivation.farm_id;

    if (entryType === "fertilizer") {
      const cost = Number(fd.amount) || 0;

      if (crop === "turmeric") {
        const { data: expData } = ok(await supabase
          .from("expense_records")
          .insert({
            cultivation_id: id,
            farm_id: farmId,
            expense_date: fd.date || today,
            category: "fertilizer",
            stage: "fertilizer",
            description: fd.fertilizer_name || null,
            amount: cost,
            notes: "Voice entry",
          })
          .select("id")
          .single());

        ok(await supabase.from("fertilizer_applications").insert({
          cultivation_id: id,
          expense_record_id: expData?.id || null,
          application_date: fd.date || today,
          fertilizer_name: fd.fertilizer_name || "Unknown",
          quantity: Number(fd.quantity) || 0,
          unit: fd.unit || "kg",
          crop_month: Number(fd.crop_month) || 0,
          growth_stage: fd.growth_stage || "",
          cost,
          notes: "Voice entry",
        }));
      } else {
        ok(await supabase.from("fertilizer_applications").insert({
          cultivation_id: id,
          application_date: fd.date || today,
          fertilizer_name: fd.fertilizer_name || "Unknown",
          quantity: Number(fd.quantity) || 0,
          unit: fd.unit || "kg",
          crop_month: Number(fd.crop_month) || 0,
          growth_stage: fd.growth_stage || "",
          cost,
          notes: "Voice entry",
        }));
      }
    } else if (entryType === "weed") {
      const startDate = fd.start_date || fd.date || today;
      const endDate = fd.end_date || fd.date || today;
      const start = new Date(startDate);
      const end = new Date(endDate);
      const days = Math.abs(Math.ceil((end.getTime() - start.getTime()) / 86400000)) + 1;
      const workers = Number(fd.workers_per_day) || 0;
      const cpd = Number(fd.cost_per_day) || 0;
      const total = days * workers * cpd || Number(fd.amount) || 0;

      if (crop === "turmeric") {
        const { data: expData } = ok(await supabase
          .from("expense_records")
          .insert({
            cultivation_id: id,
            farm_id: farmId,
            expense_date: startDate,
            category: "labour",
            stage: "weeding",
            amount: total,
            notes: "Voice entry",
          })
          .select("id")
          .single());

        ok(await supabase.from("weed_removals").insert({
          cultivation_id: id,
          expense_record_id: expData?.id || null,
          start_date: startDate,
          end_date: endDate,
          total_days: days,
          workers_per_day: workers,
          cost_per_day: cpd,
          total_cost: total,
          notes: "Voice entry",
        }));
      } else {
        ok(await supabase.from("weed_removals").insert({
          cultivation_id: id,
          start_date: startDate,
          end_date: endDate,
          total_days: days,
          workers_per_day: workers,
          cost_per_day: cpd,
          total_cost: total,
          notes: "Voice entry",
        }));
      }
    }

    await ActivityLog.added(
      "Crop",
      entryType === "fertilizer"
        ? `Voice: ${crop} fertilizer ${fd.fertilizer_name || ""} ₹${Number(fd.amount) || 0}`.replace(/\s+/g, " ")
        : `Voice: ${crop} weed removal`,
      voiceLogContext(cultivation)
    );
    toast.success(L("✅ Activity saved!", "✅ செயல்பாடு சேமிக்கப்பட்டது!"));
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const getCropLabel = (ct: string) => {
    const c = CROP_LABELS[ct];
    if (!c) return ct;
    return `${c.emoji} ${L(c.en, c.ta)}`;
  };

  const getEntryLabel = (et: string | null, st: string | null) => {
    if (!et) return "";
    if (et === "income") return L("Income", "வருமானம்");
    if (et === "fertilizer") return L("Fertilizer", "உரம்");
    if (et === "weed") return L("Weed Removal", "களை அகற்றல்");
    if (st && TURMERIC_SUB_LABELS[st]) {
      const s = TURMERIC_SUB_LABELS[st];
      return L(s.en, s.ta);
    }
    return L("Expense", "செலவு");
  };

  // ── ENTRY-TYPE SWITCH (confirm screen) ──
  // handleSave reads cropResult.entry_type (not formData), so switching
  // entry type here must update cropResult, mirrored into formData for
  // display/edit consistency.
  const setEntryType = (et: "income" | "expense" | "fertilizer" | "weed") => {
    setCropResult((prev) => (prev ? { ...prev, entry_type: et } : prev));
    setFormData((prev: Record<string, unknown>) => ({ ...prev, entry_type: et }));
  };

  const setSubType = (st: string) => {
    setFormData((prev: Record<string, unknown>) => ({ ...prev, sub_type: st }));
  };

  const setField = (key: string, value: unknown) => {
    setFormData((prev: Record<string, unknown>) => ({ ...prev, [key]: value }));
  };

  // ── INPUT HELPERS ──
  const inputCls =
    "w-full text-sm border border-gray-200 dark:border-slate-600 rounded-xl px-3 py-2.5 bg-white dark:bg-slate-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500";

  const labelCls = "text-xs text-gray-500 dark:text-gray-400 mb-1 block";

  const pillCls = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-xs font-medium border transition ${
      active
        ? "bg-green-600 border-green-600 text-white"
        : "bg-gray-100 dark:bg-slate-700 border-transparent text-gray-600 dark:text-gray-400"
    }`;

  // ── DETAIL FIELDS (crop + entry_type + sub_type specific) ──
  const renderDetailFields = () => {
    if (!cropResult) return null;
    const entryType = cropResult.entry_type;
    const crop = formData.crop_type;

    if (entryType === "weed") {
      const days =
        formData.start_date && formData.end_date
          ? Math.abs(
              Math.ceil(
                (new Date(formData.end_date).getTime() - new Date(formData.start_date).getTime()) / 86400000
              )
            ) + 1
          : 0;
      const total = days * (Number(formData.workers_per_day) || 0) * (Number(formData.cost_per_day) || 0);
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Start Date", "தொடக்க தேதி")}</label>
              <input
                type="date"
                max={today}
                value={formData.start_date || formData.date || today}
                onChange={(e) => setField("start_date", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("End Date", "முடிவு தேதி")}</label>
              <input
                type="date"
                max={today}
                value={formData.end_date || formData.date || today}
                onChange={(e) => setField("end_date", e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Workers/Day", "தொழிலாளர்/நாள்")}</label>
              <input
                type="number"
                min="0"
                value={formData.workers_per_day ?? ""}
                onChange={(e) => setField("workers_per_day", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Cost/Day (₹)", "செலவு/நாள் (₹)")}</label>
              <input
                type="number"
                min="0"
                value={formData.cost_per_day ?? ""}
                onChange={(e) => setField("cost_per_day", Number(e.target.value))}
                className={inputCls}
              />
            </div>
          </div>
          {days > 0 && (
            <p className="text-xs font-mono text-gray-600 dark:text-gray-400">
              {L("Total", "மொத்தம்")}: {days} {L("days", "நாட்கள்")} × ₹{total.toLocaleString("en-IN")}
            </p>
          )}
        </div>
      );
    }

    if (entryType === "fertilizer") {
      return (
        <div className="space-y-3">
          <div>
            <label className={labelCls}>{L("Fertilizer Name", "உரம் பெயர்")}</label>
            <input
              type="text"
              value={formData.fertilizer_name || ""}
              onChange={(e) => setField("fertilizer_name", e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Quantity", "அளவு")}</label>
              <input
                type="number"
                min="0"
                value={formData.quantity ?? ""}
                onChange={(e) => setField("quantity", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Unit", "அளவீடு")}</label>
              <select value={formData.unit || "kg"} onChange={(e) => setField("unit", e.target.value)} className={inputCls}>
                {["kg", "litre", "g"].map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Crop Month", "பயிர் மாதம்")}</label>
              <input
                type="number"
                min="0"
                value={formData.crop_month ?? ""}
                onChange={(e) => setField("crop_month", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Growth Stage", "வளர்ச்சி நிலை")}</label>
              <input
                type="text"
                value={formData.growth_stage || ""}
                onChange={(e) => setField("growth_stage", e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>{L("Cost (₹)", "செலவு (₹)")}</label>
            <input
              type="number"
              min="0"
              value={formData.amount ?? ""}
              onChange={(e) => setField("amount", Number(e.target.value))}
              className={inputCls}
            />
          </div>
        </div>
      );
    }

    if (entryType === "income") {
      if (crop === "coconut") {
        return (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Small Coconuts", "சிறிய தேங்காய்")}</label>
              <input
                type="number"
                min="0"
                value={formData.small_coconuts ?? ""}
                onChange={(e) => setField("small_coconuts", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Small Price/pc (₹)", "சிறிய விலை/து (₹)")}</label>
              <input
                type="number"
                min="0"
                value={formData.small_price ?? ""}
                onChange={(e) => setField("small_price", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Large Coconuts", "பெரிய தேங்காய்")}</label>
              <input
                type="number"
                min="0"
                value={formData.large_coconuts ?? ""}
                onChange={(e) => setField("large_coconuts", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Large Price/pc (₹)", "பெரிய விலை/து (₹)")}</label>
              <input
                type="number"
                min="0"
                value={formData.large_price ?? ""}
                onChange={(e) => setField("large_price", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div className="col-span-2">
              <label className={labelCls}>{L("Buyer Name", "வாங்குபவர் பெயர்")}</label>
              <input
                type="text"
                value={formData.buyer_name || ""}
                onChange={(e) => setField("buyer_name", e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        );
      }

      if (crop === "sugarcane") {
        return (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Quantity (Tons)", "அளவு (டன்)")}</label>
              <input
                type="number"
                min="0"
                value={formData.quantity_tons ?? ""}
                onChange={(e) => setField("quantity_tons", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Rate/Ton (₹)", "டன் விலை (₹)")}</label>
              <input
                type="number"
                min="0"
                value={formData.rate_per_ton ?? ""}
                onChange={(e) => setField("rate_per_ton", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div className="col-span-2">
              <label className={labelCls}>{L("Buyer Name (Mill)", "வாங்குபவர் (ஆலை)")}</label>
              <input
                type="text"
                value={formData.buyer_name || ""}
                onChange={(e) => setField("buyer_name", e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        );
      }

      if (crop === "turmeric") {
        return (
          <div className="space-y-3">
            <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-2 grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>{L("Bulb Qty", "கிழங்கு அளவு")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.bulb_qty ?? ""}
                  onChange={(e) => setField("bulb_qty", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Bulb Price/unit (₹)", "கிழங்கு விலை (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.bulb_price ?? ""}
                  onChange={(e) => setField("bulb_price", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Finger Qty", "விரல் அளவு")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.finger_qty ?? ""}
                  onChange={(e) => setField("finger_qty", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Finger Price/unit (₹)", "விரல் விலை (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.finger_price ?? ""}
                  onChange={(e) => setField("finger_price", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Unit", "அளவீடு")}</label>
                <select value={formData.unit || "kg"} onChange={(e) => setField("unit", e.target.value)} className={inputCls}>
                  {["kg", "quintal", "tonne"].map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>{L("Market Name", "சந்தை பெயர்")}</label>
                <input
                  type="text"
                  value={formData.market_name || ""}
                  onChange={(e) => setField("market_name", e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>{L("Buyer Name", "வாங்குபவர் பெயர்")}</label>
              <input
                type="text"
                value={formData.buyer_name || ""}
                onChange={(e) => setField("buyer_name", e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        );
      }

      if (crop === "nell") {
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Quantity", "அளவு")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.quantity ?? ""}
                  onChange={(e) => setField("quantity", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Unit", "அளவீடு")}</label>
                <select value={formData.unit || "kg"} onChange={(e) => setField("unit", e.target.value)} className={inputCls}>
                  {["kg", "ton", "padi"].map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Rate/Unit (₹)", "விலை/அலகு (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.rate_per_unit ?? ""}
                  onChange={(e) => setField("rate_per_unit", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Market Name", "சந்தை பெயர்")}</label>
                <input
                  type="text"
                  value={formData.market_name || ""}
                  onChange={(e) => setField("market_name", e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        );
      }

      if (crop === "groundnut") {
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Quantity", "அளவு")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.quantity ?? ""}
                  onChange={(e) => setField("quantity", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Unit", "அளவீடு")}</label>
                <div className="flex gap-1 bg-gray-100 dark:bg-slate-700 rounded-xl p-1">
                  {(["kg", "ton"] as const).map((u) => (
                    <button
                      key={u}
                      onClick={() => setField("quantity_unit", u)}
                      className={`flex-1 py-2 rounded-lg text-xs font-medium ${
                        (formData.quantity_unit || "kg") === u
                          ? "bg-white dark:bg-slate-600 text-green-700 dark:text-green-400 shadow-sm"
                          : "text-gray-500 dark:text-gray-400"
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <label className={labelCls}>{L("Rate/Unit (₹)", "விலை/அலகு (₹)")}</label>
              <input
                type="number"
                min="0"
                value={formData.rate_per_unit ?? ""}
                onChange={(e) => setField("rate_per_unit", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Buyer Name", "வாங்குபவர் பெயர்")}</label>
                <input
                  type="text"
                  value={formData.buyer_name || ""}
                  onChange={(e) => setField("buyer_name", e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Market", "சந்தை")}</label>
                <input
                  type="text"
                  value={formData.market_name || ""}
                  onChange={(e) => setField("market_name", e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        );
      }

      // Generic income: ellu, kuchi_kilangu, onion, fodder_corn
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Quantity", "அளவு")}</label>
              <input
                type="number"
                min="0"
                value={formData.quantity ?? ""}
                onChange={(e) => setField("quantity", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Unit", "அளவீடு")}</label>
              <select value={formData.unit || "kg"} onChange={(e) => setField("unit", e.target.value)} className={inputCls}>
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{L("Rate/Unit (₹)", "விலை/அலகு (₹)")}</label>
              <input
                type="number"
                min="0"
                value={formData.rate_per_unit ?? ""}
                onChange={(e) => setField("rate_per_unit", Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{L("Buyer Name", "வாங்குபவர் பெயர்")}</label>
              <input
                type="text"
                value={formData.buyer_name || ""}
                onChange={(e) => setField("buyer_name", e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        </div>
      );
    }

    // entryType === "expense"
    if (crop === "groundnut") {
      const sub = formData.sub_type || "land_preparation";
      return (
        <div className="space-y-3">
          <div>
            <label className={labelCls}>{L("Expense Type", "செலவு வகை")}</label>
            <div className="flex flex-wrap gap-1.5">
              {GROUNDNUT_EXPENSE_OPTIONS.map((o) => (
                <button key={o.value} onClick={() => setSubType(o.value)} className={pillCls(sub === o.value)}>
                  {L(o.en, o.ta)}
                </button>
              ))}
            </div>
          </div>
          {sub === "seed_purchase" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Quantity (kg)", "அளவு (கி)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.quantity ?? ""}
                  onChange={(e) => setField("quantity", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Rate/kg (₹)", "விலை/கி (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.rate_per_unit ?? ""}
                  onChange={(e) => setField("rate_per_unit", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>
          )}
          {sub === "dry_leaf_rolling" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("No. of Rolls", "சுருள் எண்")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.number_of_rolls ?? ""}
                  onChange={(e) => setField("number_of_rolls", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Rate/Roll (₹)", "விலை/சுருள் (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.rate_per_roll ?? ""}
                  onChange={(e) => setField("rate_per_roll", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>
          )}
          {sub !== "seed_purchase" && sub !== "dry_leaf_rolling" && (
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
          )}
        </div>
      );
    }

    if (crop === "nell") {
      const sub = formData.sub_type || "misc_labor";
      return (
        <div className="space-y-3">
          <div>
            <label className={labelCls}>{L("Expense Type", "செலவு வகை")}</label>
            <div className="flex flex-wrap gap-1.5">
              {NELL_EXPENSE_OPTIONS.map((o) => (
                <button key={o.value} onClick={() => setSubType(o.value)} className={pillCls(sub === o.value)}>
                  {L(o.en, o.ta)}
                </button>
              ))}
            </div>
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
      );
    }

    if (crop === "turmeric") {
      const sub = formData.sub_type || "A1";
      return (
        <div className="space-y-3">
          <div>
            <label className={labelCls}>{L("Common Activities", "பொதுவான செயல்பாடுகள்")}</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {TURMERIC_COMMON_KEYS.map((k) => (
                <button key={k} onClick={() => setSubType(k)} className={pillCls(sub === k)}>
                  {L(TURMERIC_SUB_LABELS[k].en, TURMERIC_SUB_LABELS[k].ta)}
                </button>
              ))}
            </div>
            <label className={labelCls}>{L("Turmeric Specific", "மஞ்சள் சிறப்பு")}</label>
            <div className="flex flex-wrap gap-1.5">
              {TURMERIC_SPECIFIC_KEYS.map((k) => (
                <button key={k} onClick={() => setSubType(k)} className={pillCls(sub === k)}>
                  {L(TURMERIC_SUB_LABELS[k].en, TURMERIC_SUB_LABELS[k].ta)}
                </button>
              ))}
            </div>
          </div>

          {sub === "A3" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Quantity (kg)", "அளவு (கி.கி)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.quantity ?? ""}
                  onChange={(e) => setField("quantity", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Price/kg (₹)", "விலை/கி.கி (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.rate_per_unit ?? ""}
                  onChange={(e) => setField("rate_per_unit", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {(sub === "B1" || sub === "B2") && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Workers Count", "தொழிலாளர் எண்ணிக்கை")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.workers_count ?? ""}
                  onChange={(e) => setField("workers_count", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Cost/Worker (₹)", "தொழிலாளர் செலவு (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.cost_per_worker ?? ""}
                  onChange={(e) => setField("cost_per_worker", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              {sub === "B2" && (
                <div className="col-span-2">
                  <label className={labelCls}>{L("Other Costs (₹)", "இதர செலவு (₹)")}</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.other_costs ?? ""}
                    onChange={(e) => setField("other_costs", Number(e.target.value))}
                    className={inputCls}
                  />
                </div>
              )}
            </div>
          )}

          {sub === "B3" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Bulb Drums", "கிழங்கு டிரம்")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.bulb_drums ?? ""}
                  onChange={(e) => setField("bulb_drums", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Finger Drums", "விரல் டிரம்")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.finger_drums ?? ""}
                  onChange={(e) => setField("finger_drums", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div className="col-span-2">
                <label className={labelCls}>{L("Total Cost (₹)", "மொத்த செலவு (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.amount ?? ""}
                  onChange={(e) => setField("amount", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {sub === "B4" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Drying Days", "உலர்த்தும் நாட்கள்")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.drying_days ?? ""}
                  onChange={(e) => setField("drying_days", Number(e.target.value))}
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
          )}

          {sub === "B5" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Polishing Cost (₹)", "மெருகூட்டல் செலவு (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.polishing_cost ?? ""}
                  onChange={(e) => setField("polishing_cost", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Labour Cost (₹)", "கூலி செலவு (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.labour_cost ?? ""}
                  onChange={(e) => setField("labour_cost", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {sub === "B6" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Bulb Bags", "கிழங்கு பை")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.bulb_bags ?? ""}
                  onChange={(e) => setField("bulb_bags", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Finger Bags", "விரல் பை")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.finger_bags ?? ""}
                  onChange={(e) => setField("finger_bags", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Packing Material Cost (₹)", "பேக்கிங் பொருள் செலவு (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.packing_material_cost ?? ""}
                  onChange={(e) => setField("packing_material_cost", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Labour Cost (₹)", "கூலி செலவு (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.labour_cost ?? ""}
                  onChange={(e) => setField("labour_cost", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {sub === "B7" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>{L("Loading Cost (₹)", "ஏற்றும் செலவு (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.loading_cost ?? ""}
                  onChange={(e) => setField("loading_cost", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{L("Transport Cost (₹)", "போக்குவரத்து செலவு (₹)")}</label>
                <input
                  type="number"
                  min="0"
                  value={formData.transport_cost ?? ""}
                  onChange={(e) => setField("transport_cost", Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {(sub === "A1" || sub === "A2") && (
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
          )}
        </div>
      );
    }

    // Generic expense: coconut, sugarcane, ellu, kuchi_kilangu, onion, fodder_corn
    const cat = formData.expense_category || "miscellaneous";
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>{L("Category", "வகை")}</label>
          <div className="flex flex-wrap gap-1.5">
            {EXPENSE_CATEGORY_OPTIONS.map((o) => (
              <button key={o.value} onClick={() => setField("expense_category", o.value)} className={pillCls(cat === o.value)}>
                {L(o.en, o.ta)}
              </button>
            ))}
          </div>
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
          <label className={labelCls}>{L("Description", "விவரம்")}</label>
          <input
            type="text"
            value={formData.description || ""}
            onChange={(e) => setField("description", e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>{L("Vendor Name", "விற்பனையாளர் பெயர்")}</label>
          <input
            type="text"
            value={formData.vendor_name || ""}
            onChange={(e) => setField("vendor_name", e.target.value)}
            className={inputCls}
          />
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
                  <span className="text-xl">🌾</span>
                  <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                    {L("Crop Voice Entry", "பயிர் குரல் உள்ளீடு")}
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
                      className="w-28 h-28 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 shadow-xl flex items-center justify-center text-white text-5xl"
                    >
                      🎤
                    </motion.button>

                    <div className="text-center">
                      <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{L("Tap to speak", "பேச தட்டவும்")}</p>
                      <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                        {L("Tap STOP when done", "முடிந்ததும் STOP தட்டவும்")}
                      </p>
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
                        animate={{ scale: [1, 1.4, 1], opacity: [0.2, 0.0, 0.2] }}
                        transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
                        className="absolute w-36 h-36 rounded-full bg-green-400"
                      />
                      <motion.div
                        animate={{ scale: [1, 1.25, 1], opacity: [0.3, 0.0, 0.3] }}
                        transition={{ duration: 2, repeat: Infinity, ease: "easeOut", delay: 0.3 }}
                        className="absolute w-28 h-28 rounded-full bg-green-400"
                      />
                      <button
                        onClick={stopListening}
                        className="relative z-10 w-24 h-24 rounded-full bg-gradient-to-br from-red-500 to-red-600 shadow-xl flex flex-col items-center justify-center text-white active:scale-95 transition-transform"
                      >
                        <div className="w-6 h-6 rounded-md bg-white mb-1.5" />
                        <span className="text-xs font-bold tracking-wide">{L("STOP", "நிறுத்து")}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <motion.div
                        animate={{ opacity: [1, 0.3, 1] }}
                        transition={{ duration: 1, repeat: Infinity }}
                        className="w-2 h-2 rounded-full bg-red-500"
                      />
                      <span className="text-sm font-mono text-gray-600 dark:text-gray-400">{formatTime(recordingTime)}</span>
                      <span className="text-xs text-green-600 dark:text-green-400 font-medium">{L("Listening...", "கேட்கிறோம்...")}</span>
                    </div>

                    <div className="w-full min-h-[60px] bg-green-50 dark:bg-green-900/20 rounded-2xl p-4 border border-green-100 dark:border-green-800/30">
                      {liveTranscript ? (
                        <p className="text-sm text-green-800 dark:text-green-300 italic">&quot;{liveTranscript}&quot;</p>
                      ) : (
                        <p className="text-sm text-green-400 text-center">{L("Start speaking...", "பேசத் தொடங்குங்கள்...")}</p>
                      )}
                    </div>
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
                      🌾
                    </motion.div>
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{L("Understanding your input...", "புரிந்துகொள்கிறோம்...")}</p>
                    {finalTranscript && (
                      <div className="w-full bg-gray-50 dark:bg-slate-700/50 rounded-xl p-3">
                        <p className="text-xs text-gray-500 italic text-center">&quot;{finalTranscript}&quot;</p>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* ── SELECT CULTIVATION ── */}
                {voiceState === "select_cultivation" && cropResult && (
                  <motion.div
                    key="select_cultivation"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="space-y-3"
                  >
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      {getCropLabel(cropResult.crop_type || "")} — {L("Which field?", "எந்த நிலம்?")}
                    </p>
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {cultivations.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => handleCultivationSelect(c)}
                          className="w-full text-left bg-gray-50 dark:bg-slate-700/50 hover:bg-green-50 dark:hover:bg-green-900/20 rounded-xl p-3 transition-colors"
                        >
                          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{c.farm_name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            {c.variety_name ? `${c.variety_name} · ` : ""}
                            {c.area ? `${c.area} ${L("acres", "ஏக்கர்")} · ` : ""}
                            {c.start_date ? L("Started ", "தொடங்கியது ") + c.start_date : ""}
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
                {voiceState === "confirm" && cropResult && (
                  <motion.div key="confirm" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                    {finalTranscript && (
                      <div className="bg-gray-50 dark:bg-slate-700/30 rounded-xl px-3 py-2">
                        <p className="text-xs text-gray-400 mb-0.5">{L("You said:", "நீங்கள் சொன்னது:")}</p>
                        <p className="text-xs text-gray-600 dark:text-gray-300 italic">&quot;{finalTranscript}&quot;</p>
                      </div>
                    )}

                    {!selectedCultivation ? (
                      // Couldn't detect a crop from voice — let the user pick one manually.
                      <div>
                        <label className={labelCls}>{L("Which crop?", "எந்த பயிர்?")}</label>
                        <div className="grid grid-cols-3 gap-2">
                          {Object.entries(CROP_LABELS).map(([value, c]) => (
                            <button
                              key={value}
                              onClick={() => handleManualCropPick(value)}
                              className="py-2.5 rounded-xl bg-gray-100 dark:bg-slate-700 text-xs font-medium flex flex-col items-center gap-1 text-gray-600 dark:text-gray-400 active:scale-95 transition-all"
                            >
                              <span className="text-lg">{c.emoji}</span>
                              <span>{L(c.en, c.ta)}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="bg-green-50 dark:bg-green-900/20 rounded-xl px-3 py-2 flex items-center justify-between">
                          <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                            {getCropLabel(selectedCultivation.crop_type)} · {selectedCultivation.farm_name}
                          </span>
                          <span className="text-xs text-green-700 dark:text-green-400 font-medium">
                            {getEntryLabel(cropResult.entry_type, formData.sub_type)}
                          </span>
                        </div>

                        {/* Entry type */}
                        <div>
                          <label className={labelCls}>{L("Type", "வகை")}</label>
                          <div className="flex gap-2">
                            {(
                              [
                                { key: "income", icon: "💵", en: "Income", ta: "வருமானம்" },
                                { key: "expense", icon: "💰", en: "Expense", ta: "செலவு" },
                                { key: "fertilizer", icon: "🌱", en: "Fertilizer", ta: "உரம்" },
                                { key: "weed", icon: "🌿", en: "Weed", ta: "களை" },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.key}
                                onClick={() => setEntryType(opt.key)}
                                className={`flex-1 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1 transition-all active:scale-95 ${
                                  cropResult.entry_type === opt.key
                                    ? "bg-green-600 text-white"
                                    : "bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-400"
                                }`}
                              >
                                {opt.icon}
                                {L(opt.en, opt.ta)}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Date — weed uses its own start/end date fields instead */}
                        {cropResult.entry_type !== "weed" && (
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
                        )}

                        {renderDetailFields()}
                      </>
                    )}

                    {/* Action buttons */}
                    {selectedCultivation && (
                      <div className="flex gap-3 pt-1">
                        <button
                          onClick={resetState}
                          className="flex-1 py-3 rounded-xl bg-gray-100 dark:bg-slate-700 text-sm font-medium text-gray-600 dark:text-gray-400"
                        >
                          🔄 {L("Try Again", "மீண்டும்")}
                        </button>
                        <button onClick={handleSave} className="flex-1 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-medium">
                          ✅ {L("Save", "சேமி")}
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* ── SAVING ── */}
                {voiceState === "saving" && (
                  <motion.div key="saving" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-4 py-8">
                    <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} className="text-4xl">
                      🌾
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
