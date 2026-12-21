"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { AnimatePresence, motion, Reorder, useDragControls } from "framer-motion";
import Sidebar from "../components/Sidebar";
import { StaggerContainer, StaggerItem } from "../components/AnimatedContainer";
import { SuccessCheckmark } from "../components/SuccessAnimation";
import EmptyState from "../components/EmptyState";
import DeleteConfirmDialog from "../components/DeleteConfirmDialog";
import { useDeleteConfirm } from "../hooks/useDeleteConfirm";
import { SkeletonDashboard } from "../components/Skeleton";
import DarkModeToggle from "../components/DarkModeToggle";
import NotificationBell from "../components/NotificationBell";
import VoiceBottomSheet from "@/components/VoiceBottomSheet";
import CropVoiceBottomSheet from "@/components/CropVoiceBottomSheet";
import TractorVoiceBottomSheet from "@/components/TractorVoiceBottomSheet";
import ChatWidget from "../components/ChatWidget";
import WeatherWidget from "../components/WeatherWidget";
import PullToRefresh from "../components/PullToRefresh";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { ActivityLog } from "../lib/activityLog";
import { getValidationMessage } from "../lib/validation";
import { supabase } from "../lib/supabase";
import { useLang } from "../lib/useLang";
import { orderFarmIds, reconcileOrder, toggleFavourite, buildPrefRows, type FarmOrder, type FarmPref } from "../lib/farmOrder";

const farmGradients = [
  "from-green-50 to-emerald-50 border-green-100 dark:from-green-900/20 dark:to-emerald-900/20 dark:border-green-800/40",
  "from-amber-50 to-yellow-50 border-amber-100 dark:from-amber-900/20 dark:to-yellow-900/20 dark:border-amber-800/40",
  "from-blue-50 to-sky-50 border-blue-100 dark:from-blue-900/20 dark:to-sky-900/20 dark:border-blue-800/40",
  "from-orange-50 to-red-50 border-orange-100 dark:from-orange-900/20 dark:to-red-900/20 dark:border-orange-800/40",
  "from-teal-50 to-cyan-50 border-teal-100 dark:from-teal-900/20 dark:to-cyan-900/20 dark:border-teal-800/40",
  "from-purple-50 to-fuchsia-50 border-purple-100 dark:from-purple-900/20 dark:to-fuchsia-900/20 dark:border-purple-800/40",
];

const farmAccentColors = ["bg-green-500", "bg-amber-500", "bg-blue-500", "bg-orange-500", "bg-teal-500", "bg-purple-500"];

type Farm = {
  id: string;
  name: string;
  total_area: number;
  has_well: boolean;
  has_motor: boolean;
};

type FarmCardLabels = {
  well: string;
  motor: string;
  yes: string;
  no: string;
  acres: string;
  crops: (n: number) => string;
  del: string;
  fav: string;
  unfav: string;
  drag: string;
};

// One draggable farm row.
// - Dragging starts ONLY from the ⋮⋮ handle. The handle is a sibling of the
//   <Link>, never inside it, so a press on it can't turn into navigation,
//   text selection or a native link drag (which is what made mouse drags
//   "do nothing" when the press landed a few px off the old 24px handle).
// - touch-action: none on the handle only; the card itself is pan-y so
//   vertical swipes always scroll.
function FarmCard({
  farm,
  index,
  isFavourite,
  cropsCount,
  labels,
  onToggleFavourite,
  onDelete,
  onDrop,
}: {
  farm: Farm;
  index: number;
  isFavourite: boolean;
  cropsCount: number;
  labels: FarmCardLabels;
  onToggleFavourite: (e: React.MouseEvent, farm: Farm) => void;
  onDelete: (e: React.MouseEvent, farm: Farm) => void;
  onDrop: () => void;
}) {
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  // Timestamp of the last drop — a click arriving right after it is the tail
  // of the drag gesture, not a tap, and must not open the farm.
  const droppedAtRef = useRef(0);

  return (
    <Reorder.Item
      as="div"
      value={farm.id}
      dragListener={false}
      dragControls={controls}
      onDragStart={() => {
        setDragging(true);
        document.body.style.cursor = "grabbing";
      }}
      onDragEnd={() => {
        setDragging(false);
        document.body.style.cursor = "";
        droppedAtRef.current = Date.now();
        onDrop();
      }}
      data-testid="farm-card"
      data-farm-id={farm.id}
      className="relative rounded-2xl"
      style={{ touchAction: "pan-y" }}
      whileDrag={{ scale: 1.02, zIndex: 20, boxShadow: "0 12px 28px rgba(0, 0, 0, 0.18)" }}
    >
      <button
        type="button"
        aria-label={labels.drag}
        title={labels.drag}
        data-testid="farm-drag-handle"
        onPointerDown={(e) => {
          e.preventDefault(); // no focus ring / text selection on press
          controls.start(e);
        }}
        // A downward drag at the top of the list would otherwise also be read
        // as pull-to-refresh.
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        style={{ touchAction: "none" }}
        className={`absolute left-0 top-0 bottom-0 z-10 w-10 flex items-center justify-center rounded-l-2xl text-sm leading-none select-none text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        ⋮⋮
      </button>
      <Link
        href={`/farms/${farm.id}`}
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        onClick={(e) => {
          if (Date.now() - droppedAtRef.current < 400) e.preventDefault();
        }}
        className="block"
      >
        <div
          className={`relative overflow-hidden flex items-center gap-2 sm:gap-3 pl-10 pr-1 sm:pr-3 py-3 rounded-2xl border bg-gradient-to-br ${farmGradients[index % farmGradients.length]} transition-shadow duration-200 sm:hover:shadow-md cursor-pointer`}
        >
          <span className={`absolute left-0 top-0 bottom-0 w-1 ${farmAccentColors[index % farmAccentColors.length]}`} />
          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-white/70 dark:bg-slate-800/60 rounded-xl flex items-center justify-center text-base sm:text-lg shrink-0">
            🌳
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-sm text-primary truncate leading-5">{farm.name}</h3>
            <p className="text-xs text-gray-600 dark:text-gray-400 truncate leading-4" data-testid="farm-meta">
              <span className="sm:hidden">
                {farm.total_area} {labels.acres} ·{" "}
              </span>
              {labels.crops(cropsCount)} · {labels.well}: {farm.has_well ? labels.yes : labels.no} · {labels.motor}:{" "}
              {farm.has_motor ? labels.yes : labels.no}
            </p>
          </div>
          <div className="hidden sm:block text-right shrink-0">
            <span className="text-primary text-xs">{farm.total_area}</span>
            <span className="text-primary text-xs ml-1">{labels.acres}</span>
          </div>
          <button
            onClick={(e) => onToggleFavourite(e, farm)}
            title={isFavourite ? labels.unfav : labels.fav}
            aria-label={isFavourite ? labels.unfav : labels.fav}
            aria-pressed={isFavourite}
            data-testid="farm-favourite"
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center text-base sm:text-lg shrink-0 transition-transform active:scale-90 ${
              isFavourite ? "text-amber-400" : "text-gray-300 dark:text-gray-600 hover:text-amber-300"
            }`}
          >
            {isFavourite ? "★" : "☆"}
          </button>
          <button
            onClick={(e) => onDelete(e, farm)}
            title={labels.del}
            aria-label={labels.del}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-red-400 hover:text-red-600 text-xs font-medium shrink-0 transition-colors"
          >
            🗑️
          </button>
        </div>
      </Link>
    </Reorder.Item>
  );
}

export default function Dashboard() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useLang();
  const [activeCropsCount, setActiveCropsCount] = useState<number>(0);
  const [showVoiceMenu, setShowVoiceMenu] = useState(false);
  const [showLivestockVoice, setShowLivestockVoice] = useState(false);
  const [showCropVoice, setShowCropVoice] = useState(false);
  const [showTractorVoice, setShowTractorVoice] = useState(false);

  // Add farm form
  const [farmName, setFarmName] = useState("");
  const [area, setArea] = useState("");
  const [hasWell, setHasWell] = useState(true);
  const [hasMotor, setHasMotor] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showAddFarmModal, setShowAddFarmModal] = useState(false);
  const { isOpen: deleteOpen, confirmDelete, handleConfirm: handleDeleteConfirm, handleCancel: handleDeleteCancel } = useDeleteConfirm();

  // Per-user favourites + order (user_farm_prefs, keyed by the Supabase auth user id).
  const [order, setOrder] = useState<FarmOrder>({ favourites: [], others: [] });
  const userIdRef = useRef<string | null>(null);
  const orderRef = useRef<FarmOrder>({ favourites: [], others: [] });
  const lastSavedRef = useRef<FarmOrder>({ favourites: [], others: [] });
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);
  const mainRef = useRef<HTMLElement>(null);
  const [cropsByFarm, setCropsByFarm] = useState<Record<string, number>>({});

  const applyOrder = (next: FarmOrder) => {
    orderRef.current = next;
    setOrder(next);
  };

  const persistOrder = async () => {
    saveTimerRef.current = null;
    const snapshot = orderRef.current;
    const userId = userIdRef.current;
    if (!userId) return;
    savingRef.current = true;
    const { error } = await supabase
      .from("user_farm_prefs")
      .upsert(buildPrefRows(userId, snapshot), { onConflict: "user_id,farm_id" });
    savingRef.current = false;
    if (error) {
      console.error("Saving farm order failed:", error.message);
      toast.error(lang === "ta" ? "வரிசையை சேமிக்க முடியவில்லை" : "Could not save farm order", { id: "farm-order" });
      // Revert only if nothing newer was queued while this save was in flight.
      if (orderRef.current === snapshot) applyOrder(lastSavedRef.current);
      return;
    }
    lastSavedRef.current = snapshot;
  };
  const persistOrderRef = useRef(persistOrder);
  useEffect(() => {
    persistOrderRef.current = persistOrder;
  });

  // Debounced: one upsert ~500ms after the last drop/star tap.
  const scheduleSave = () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => void persistOrderRef.current(), 500);
  };

  // silent: refresh in place (pull-to-refresh) instead of swapping the list
  // for a skeleton, which made the page jump.
  const fetchFarms = async ({ silent = false }: { silent?: boolean } = {}) => {
    if (!silent) setLoading(true);
    const [{ data, error }, { data: userData }, { data: activeCrops }] = await Promise.all([
      supabase.from("farms").select("*").order("created_at", { ascending: false }),
      supabase.auth.getUser(),
      // Same "active" definition as the Active Crops stat.
      supabase.from("cultivations").select("farm_id").is("end_date", null),
    ]);
    const counts: Record<string, number> = {};
    (activeCrops ?? []).forEach((c: { farm_id: string }) => {
      counts[c.farm_id] = (counts[c.farm_id] ?? 0) + 1;
    });
    setCropsByFarm(counts);
    const userId = userData.user?.id ?? null;
    userIdRef.current = userId;

    let prefs: FarmPref[] = [];
    if (userId) {
      const { data: prefData, error: prefError } = await supabase
        .from("user_farm_prefs")
        .select("farm_id, is_favourite, sort_order")
        .eq("user_id", userId);
      if (prefError) console.error("Loading farm preferences failed:", prefError.message);
      else prefs = prefData ?? [];
    }

    if (!error && data) {
      setFarms(data);
      const ids = data.map((f: Farm) => f.id);
      const saved = orderFarmIds(ids, prefs);
      lastSavedRef.current = saved;
      // A drag/star still waiting for (or in) its debounced save must not be
      // overwritten by the database order — that snapped the list back.
      const pending = saveTimerRef.current !== null || savingRef.current;
      applyOrder(pending ? reconcileOrder(orderRef.current, ids, prefs) : saved);
    }
    if (!silent) setLoading(false);
  };

  const handleToggleFavourite = (e: React.MouseEvent, farm: Farm) => {
    e.preventDefault();
    e.stopPropagation();
    if (!userIdRef.current) {
      toast.error(lang === "ta" ? "மீண்டும் உள்நுழையவும்" : "Please sign in again to save favourites");
      return;
    }
    applyOrder(toggleFavourite(orderRef.current, farm.id));
    scheduleSave();
  };

  const fetchActiveCropsCount = async () => {
    const { count: cropCount } = await supabase
      .from("cultivations")
      .select("*", { count: "exact", head: true })
      .is("end_date", null);
    setActiveCropsCount(cropCount || 0);
  };

  useEffect(() => {
    // Microtask: fetchFarms sets state before its first await (lint pattern).
    Promise.resolve().then(() => {
      fetchFarms();
      fetchActiveCropsCount();
    });
    return () => {
      // Leaving the page inside the debounce window must not lose the order.
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        void persistOrderRef.current();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addFarm = async () => {
    if (!farmName.trim() || !area) {
      toast.error(lang === "ta" ? "நிலம் பெயர் மற்றும் பரப்பளவு தேவை" : "Farm name and area are required");
      return;
    }
    if (farmName.trim().length < 2) {
      toast.error(getValidationMessage("min_chars", lang));
      return;
    }
    if (farmName.length > 50) {
      toast.error(getValidationMessage("max_chars", lang));
      return;
    }
    const areaVal = Number(area);
    if (!areaVal || areaVal <= 0) {
      toast.error(getValidationMessage("min_area", lang));
      return;
    }

    const payload = {
      name: farmName.trim(),
      total_area: parseFloat(area),
      has_well: hasWell,
      has_motor: hasMotor,
    };

    setSaving(true);
    try {
      const { error } = await supabase.from("farms").insert(payload);
      if (error) {
        toast.error("Error saving farm: " + error.message);
      } else {
        toast.success(lang === "ta" ? "சேமிக்கப்பட்டது!" : "Saved successfully!");
        await ActivityLog.added("Farm", `New farm: ${farmName.trim()}`);
        setFarmName("");
        setArea("");
        setHasWell(true);
        setHasMotor(true);
        setShowAddFarmModal(false);
        setShowSuccess(true);
        setTimeout(() => setShowSuccess(false), 2000);
        fetchFarms();
      }
    } catch (err) {
      console.error("Unexpected error saving farm:", err);
      toast.error("Unexpected error saving farm: " + (err instanceof Error ? err.message : String(err)));
    }
    setSaving(false);
  };

  const deleteFarm = (e: React.MouseEvent, farm: Farm) => {
    e.preventDefault();
    e.stopPropagation();
    confirmDelete(async () => {
      const { error } = await supabase.from("farms").delete().eq("id", farm.id);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(lang === "ta" ? "நிலம் நீக்கப்பட்டது" : "Farm deleted successfully");
      await ActivityLog.deleted("Farm", `Farm deleted: ${farm.name}`);
      fetchFarms();
    });
  };

  const totalArea = farms.reduce((sum, f) => sum + Number(f.total_area), 0);

  const t = {
    title: lang === "ta" ? "மருதம் பண்ணை மேலாண்மை அமைப்பு" : "Marutham Farm Management System",
    tagline: lang === "ta" ? "உழைப்பே உயர்வு" : "Rooted in Tradition, Driven by Data",
    totalFarms: lang === "ta" ? "மொத்த நிலங்கள்" : "Total Farms",
    totalArea: lang === "ta" ? "மொத்த பரப்பு" : "Total Area",
    activeCrops: lang === "ta" ? "செயலில் உள்ள பயிர்கள்" : "Active Crops",
    addFarm: lang === "ta" ? "நிலம் சேர்க்க" : "Add Farm",
    farmName: lang === "ta" ? "நிலத்தின் பெயர்" : "Farm Name",
    areaAcres: lang === "ta" ? "பரப்பளவு (ஏக்கர்)" : "Area (Acres)",
    well: lang === "ta" ? "கிணறு" : "Well",
    motor: lang === "ta" ? "மோட்டார்" : "Motor",
    save: lang === "ta" ? "சேமி" : "Save Farm",
    myFarms: lang === "ta" ? "என் நிலங்கள்" : "My Farms",
    yes: lang === "ta" ? "உண்டு" : "Yes",
    no: lang === "ta" ? "இல்லை" : "No",
    loading: lang === "ta" ? "ஏற்றுகிறது..." : "Loading...",
    noFarms: lang === "ta" ? "நிலங்கள் எதுவும் இல்லை. மேலே சேர்க்கவும்." : "No farms yet. Add one above.",
    acres: lang === "ta" ? "ஏக்கர்" : "Acres",
    addNewFarm: lang === "ta" ? "புதிய பண்ணை சேர்" : "Add New Farm",
    cancel: lang === "ta" ? "ரத்து" : "Cancel",
    favourites: lang === "ta" ? "பிடித்தவை" : "Favourites",
    otherFarms: lang === "ta" ? "மற்ற நிலங்கள்" : "Other farms",
  };

  const farmById = new Map(farms.map((f) => [f.id, f]));
  const cardLabels: FarmCardLabels = {
    well: t.well,
    motor: t.motor,
    yes: t.yes,
    no: t.no,
    acres: t.acres,
    crops: (n: number) => (lang === "ta" ? `${n} பயிர்${n === 1 ? "" : "கள்"}` : `${n} crop${n === 1 ? "" : "s"}`),
    del: lang === "ta" ? "நீக்கு" : "Delete",
    fav: lang === "ta" ? "பிடித்தவையில் சேர்" : "Add to favourites",
    unfav: lang === "ta" ? "பிடித்தவையிலிருந்து நீக்கு" : "Remove from favourites",
    drag: lang === "ta" ? "இழுத்து வரிசைப்படுத்து" : "Drag to reorder",
  };

  return (
    <div className="flex h-screen overflow-hidden bg-page">
      <Sidebar lang={lang} setLang={setLang} />

      {/* layoutScroll: framer measures the farm list relative to this scroller,
          so Reorder's layout animations never use stale, scroll-shifted boxes. */}
      <motion.main ref={mainRef} layoutScroll className="flex-1 p-3 overflow-y-auto overflow-x-hidden flex flex-col pb-20">
        <PullToRefresh
          onRefresh={async () => {
            await Promise.all([fetchFarms({ silent: true }), fetchActiveCropsCount()]);
          }}
          language={lang}
          scrollRef={mainRef}
        >
        <div className="max-w-6xl mx-auto w-full flex flex-col gap-3">

          {/* Header */}
          <div className="bg-white rounded-2xl shadow-sm border border-green-100 p-3 flex flex-col gap-3 shrink-0">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-4xl shrink-0">👨‍🌾</span>
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{t.title}</h1>
                  <p className="text-xs text-gray-500 mt-0.5">{t.tagline}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <DarkModeToggle />

                {/* Single unified voice button */}
                <div className="relative">
                  <motion.button
                    onClick={() => setShowVoiceMenu(!showVoiceMenu)}
                    whileTap={{ scale: 0.9 }}
                    className="relative w-9 h-9 rounded-full flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors"
                    title={lang === "ta" ? "குரல் உள்ளீடு" : "Voice Input"}
                  >
                    {/* Mic SVG icon */}
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                      <line x1="12" y1="19" x2="12" y2="23" />
                      <line x1="8" y1="23" x2="16" y2="23" />
                    </svg>
                    {/* Green dot indicator */}
                    <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-green-500" />
                  </motion.button>

                  {/* Voice menu dropdown */}
                  <AnimatePresence>
                    {showVoiceMenu && (
                      <>
                        {/* Backdrop to close */}
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="fixed inset-0 z-40"
                          onClick={() => setShowVoiceMenu(false)}
                        />

                        {/* Menu */}
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9, y: -8 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.9, y: -8 }}
                          transition={{ duration: 0.15 }}
                          className="absolute left-0 sm:left-auto sm:right-0 top-11 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-gray-100 dark:border-slate-700 p-1.5 z-50 min-w-[160px]"
                        >
                          {/* Livestock */}
                          <button
                            onClick={() => {
                              setShowVoiceMenu(false);
                              setShowLivestockVoice(true);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors text-left"
                          >
                            <span className="text-base">🐄</span>
                            <div>
                              <p className="text-xs font-medium text-gray-800 dark:text-gray-200">
                                {lang === "ta" ? "கால்நடை" : "Livestock"}
                              </p>
                              <p className="text-xs text-gray-400">
                                {lang === "ta" ? "பால், செலவு, வருமானம்" : "Milk, expense, income"}
                              </p>
                            </div>
                          </button>

                          {/* Crops */}
                          <button
                            onClick={() => {
                              setShowVoiceMenu(false);
                              setShowCropVoice(true);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors text-left"
                          >
                            <span className="text-base">🌾</span>
                            <div>
                              <p className="text-xs font-medium text-gray-800 dark:text-gray-200">
                                {lang === "ta" ? "பயிர்கள்" : "Crops"}
                              </p>
                              <p className="text-xs text-gray-400">
                                {lang === "ta" ? "வருமானம், செலவு, உரம்" : "Income, expense, fertilizer"}
                              </p>
                            </div>
                          </button>

                          {/* Tractor */}
                          <button
                            onClick={() => {
                              setShowVoiceMenu(false);
                              setShowTractorVoice(true);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors text-left"
                          >
                            <span className="text-base">🚜</span>
                            <div>
                              <p className="text-xs font-medium text-gray-800 dark:text-gray-200">
                                {lang === "ta" ? "டிராக்டர்" : "Tractor"}
                              </p>
                              <p className="text-xs text-gray-400">
                                {lang === "ta" ? "நேரம், டீசல், பராமரிப்பு" : "Usage, diesel, maintenance"}
                              </p>
                            </div>
                          </button>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>

                <NotificationBell language={lang} />
              </div>
            </div>

            {/* Weather banner BELOW title */}
            <WeatherWidget language={lang} />
          </div>

          {loading ? (
            <SkeletonDashboard />
          ) : (
          <>
          {/* Stats Cards */}
          <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 shrink-0">
            {[
              { label: t.totalFarms, value: farms.length, decimals: 0, suffix: "", color: "text-primary", bg: "bg-green-50", icon: "🌳" },
              { label: t.totalArea, value: totalArea, decimals: 2, suffix: ` ${t.acres}`, color: "text-blue-700", bg: "bg-blue-50", icon: "📐" },
              { label: t.activeCrops, value: activeCropsCount, decimals: 0, suffix: "", color: "text-amber-700", bg: "bg-amber-50", icon: "🌾" },
            ].map((card) => (
              <StaggerItem key={card.label}>
                <div className={`${card.bg} rounded-2xl p-5 border border-white shadow-sm relative overflow-hidden transition-all duration-200 hover:shadow-md hover:-translate-y-0.5`}>
                  <div className="absolute top-0 right-0 w-20 h-20 bg-white/40 rounded-full -mr-8 -mt-8" />
                  <div className="flex justify-between items-start mb-1">
                    <p className="text-sm text-gray-700">{card.label}</p>
                    <span className="text-base">{card.icon}</span>
                  </div>
                  <p className={`text-2xl font-bold ${card.color}`}>
                    <AnimatedNumber value={card.value} decimals={card.decimals} suffix={card.suffix} />
                  </p>
                </div>
              </StaggerItem>
            ))}
          </StaggerContainer>

          {/* Farms List */}
          <div className="bg-white rounded-2xl shadow-sm border border-green-100 p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                <span className="w-6 h-6 bg-green-100 rounded-lg flex items-center justify-center text-xs">🌳</span>
                {t.myFarms}
              </h2>
              <button
                onClick={() => setShowAddFarmModal(true)}
                className="flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-white rounded-xl px-3 py-1.5 text-xs font-medium transition shadow-sm active:scale-95"
              >
                + {t.addFarm}
              </button>
            </div>

            {farms.length === 0 ? (
              <EmptyState
                type="land"
                title={lang === "ta" ? "நிலங்கள் இல்லை" : "No farms added yet"}
                subtitle={t.noFarms}
              />
            ) : (
              <div className="space-y-2">
                {(["favourites", "others"] as const).map((group) =>
                  order[group].length === 0 ? null : (
                    <div key={group} data-testid={`farm-group-${group}`}>
                      {order.favourites.length > 0 && (
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 px-1">
                          {group === "favourites" ? `★ ${t.favourites}` : t.otherFarms}
                        </p>
                      )}
                      <Reorder.Group
                        as="div"
                        axis="y"
                        values={order[group]}
                        onReorder={(ids: string[]) => applyOrder({ ...orderRef.current, [group]: ids })}
                        className="space-y-2"
                        style={{ touchAction: "pan-y" }}
                      >
                        {order[group].map((farmId) => {
                          const farm = farmById.get(farmId);
                          if (!farm) return null;
                          const i = (group === "favourites" ? 0 : order.favourites.length) + order[group].indexOf(farmId);
                          return (
                            <FarmCard
                              key={farm.id}
                              farm={farm}
                              index={i}
                              isFavourite={group === "favourites"}
                              cropsCount={cropsByFarm[farm.id] ?? 0}
                              labels={cardLabels}
                              onToggleFavourite={handleToggleFavourite}
                              onDelete={deleteFarm}
                              onDrop={scheduleSave}
                            />
                          );
                        })}
                      </Reorder.Group>
                    </div>
                  )
                )}
              </div>
            )}
          </div>
          </>
          )}

        </div>
        </PullToRefresh>
      </motion.main>

      {/* Add Farm Modal */}
      <AnimatePresence>
        {showAddFarmModal && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAddFarmModal(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50"
            />

            {/* Modal */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-x-4 bottom-0 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-full sm:max-w-md bg-white dark:bg-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl z-50 p-5 pb-8 sm:pb-5"
            >
              {/* Handle bar (mobile) */}
              <div className="flex justify-center mb-4 sm:hidden">
                <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-slate-600" />
              </div>

              {/* Header */}
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                  🏡 {t.addNewFarm}
                </h2>
                <button
                  onClick={() => setShowAddFarmModal(false)}
                  className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-700 flex items-center justify-center text-gray-500 text-sm active:scale-95"
                >
                  ✕
                </button>
              </div>

              {/* Form fields - same as before */}
              <div className="space-y-3">
                <div>
                  <label className="block mb-0.5 text-xs text-gray-600 dark:text-gray-400">
                    {t.farmName}
                  </label>
                  <input
                    type="text"
                    placeholder={t.farmName}
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-2 py-1.5 text-sm bg-white dark:bg-slate-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block mb-0.5 text-xs text-gray-600 dark:text-gray-400">
                    {t.areaAcres}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    onKeyDown={(e) => { if (e.key === "-") e.preventDefault(); }}
                    placeholder="0.00"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-2 py-1.5 text-sm bg-white dark:bg-slate-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={hasWell ? "yes" : "no"}
                    onChange={(e) => setHasWell(e.target.value === "yes")}
                    className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-2 py-1.5 text-sm bg-white dark:bg-slate-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                  >
                    <option className="text-gray-900" value="yes">{t.well}: {t.yes}</option>
                    <option className="text-gray-900" value="no">{t.well}: {t.no}</option>
                  </select>
                  <select
                    value={hasMotor ? "yes" : "no"}
                    onChange={(e) => setHasMotor(e.target.value === "yes")}
                    className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-2 py-1.5 text-sm bg-white dark:bg-slate-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                  >
                    <option className="text-gray-900" value="yes">{t.motor}: {t.yes}</option>
                    <option className="text-gray-900" value="no">{t.motor}: {t.no}</option>
                  </select>
                </div>

                {/* Action buttons */}
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => setShowAddFarmModal(false)}
                    className="flex-1 py-2.5 rounded-xl bg-gray-100 dark:bg-slate-700 text-sm font-medium text-gray-600 dark:text-gray-400 active:scale-95 transition-all"
                  >
                    {t.cancel}
                  </button>
                  <button
                    onClick={addFarm}
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-primary hover:bg-primary/90 disabled:bg-primary/40 text-white text-sm font-medium active:scale-95 transition-all"
                  >
                    {saving ? "..." : t.save}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <ChatWidget language={lang} />
      <SuccessCheckmark show={showSuccess} message={lang === "ta" ? "சேமிக்கப்பட்டது!" : "Saved!"} />
      <DeleteConfirmDialog isOpen={deleteOpen} onConfirm={handleDeleteConfirm} onCancel={handleDeleteCancel} language={lang} />
      <VoiceBottomSheet isOpen={showLivestockVoice} onClose={() => setShowLivestockVoice(false)} language={lang} />
      <CropVoiceBottomSheet isOpen={showCropVoice} onClose={() => setShowCropVoice(false)} language={lang} />
      <TractorVoiceBottomSheet isOpen={showTractorVoice} onClose={() => setShowTractorVoice(false)} language={lang} />
    </div>
  );
}
