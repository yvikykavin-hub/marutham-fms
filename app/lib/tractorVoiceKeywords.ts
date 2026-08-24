import { extractNumbers } from "./voiceKeywords";

export { extractNumbers };

// ================================
// ENTRY TYPE DETECTION
// ================================
export const TRACTOR_USAGE_KEYWORDS = [
  // English
  "usage",
  "hours",
  "used tractor",
  "worked",
  "ploughing",
  "transport",
  "operated",
  "ran tractor",
  "tractor ran",
  "started at",
  "finished at",
  "from",
  "to",
  "duration",
  "operating hours",
  // Tamil
  "பயன்பாடு",
  "நேரம்",
  "டிராக்டர் ஓட்டினோம்",
  "உழுதோம்",
  "போக்குவரத்து",
  "டிராக்டர் பயன்படுத்தினோம்",
  "தொடங்கினோம்",
  "முடித்தோம்",
  "மணி முதல்",
  "மணி வரை",
];

export const TRACTOR_DIESEL_KEYWORDS = [
  // English
  "diesel",
  "fuel",
  "petrol",
  "filled",
  "litres",
  "liters",
  "fuel expense",
  "diesel cost",
  "filled diesel",
  "put diesel",
  // Tamil
  "டீசல்",
  "எரிபொருள்",
  "டீசல் நிரப்பினோம்",
  "டீசல் போட்டோம்",
  "லிட்டர்",
  "டீசல் செலவு",
];

export const TRACTOR_EXPENSE_KEYWORDS = [
  // English
  "expense",
  "spent",
  "paid",
  "cost",
  "repair",
  "maintenance",
  "service",
  "oil change",
  "gear oil",
  "hydraulic oil",
  "engine oil",
  "battery",
  "tyre",
  "tire",
  // Tamil
  "செலவு",
  "பழுது",
  "பராமரிப்பு",
  "சர்வீஸ்",
  "ஆயில் மாற்றம்",
  "கியர் ஆயில்",
  "பேட்டரி",
  "டயர்",
  "எஞ்சின் ஆயில்",
];

// ================================
// PURPOSE KEYWORDS (for usage)
// ================================
export const TRACTOR_PURPOSE_KEYWORDS: Record<string, string[]> = {
  ploughing: ["ploughing", "plough", "plowed", "tilling", "உழுதோம்", "உழவு", "நிலம் உழுதோம்"],
  transport: ["transport", "carrying", "hauling", "போக்குவரத்து", "கொண்டு சென்றோம்", "ஏற்றி சென்றோம்"],
  levelling: ["levelling", "leveling", "grading", "சமன் செய்தோம்", "நிலம் சமன்"],
  spraying: ["spraying", "spray", "தெளித்தோம்", "மருந்து தெளிப்பு"],
  harvesting: ["harvesting", "harvest", "அறுவடை", "அறுவடை செய்தோம்"],
  rotavating: ["rotavating", "rotavator", "ரோட்டவேட்டர்"],
  other: ["other", "misc", "மற்றவை"],
};

// ================================
// MAINTENANCE TYPE KEYWORDS
// ================================
export const TRACTOR_MAINTENANCE_KEYWORDS: Record<string, string[]> = {
  gear_oil: ["gear oil", "gear oil change", "கியர் ஆயில்", "கியர் ஆயில் மாற்றம்"],
  hydraulic_oil: ["hydraulic oil", "hydraulic", "ஹைட்ராலிக் ஆயில்", "ஹைட்ராலிக்"],
  engine_oil: ["engine oil", "oil change", "எஞ்சின் ஆயில்", "ஆயில் மாற்றம்"],
  battery: ["battery", "battery replacement", "பேட்டரி", "பேட்டரி மாற்றம்"],
  tyre: ["tyre", "tire", "tyre replacement", "டயர்", "டயர் மாற்றம்"],
  repair: ["repair", "mechanic", "fix", "பழுது", "பழுதுபார்ப்பு", "மெக்கானிக்"],
};

// ================================
// TIME EXTRACTION HELPERS
// ================================

// Extract a single time in HH:MM (24-hour) format from Tamil/English speech.
// `fullTranscript` is the whole original utterance, passed through so a bare
// "8 மணி" token (already stripped of its காலை/மாலை prefix by whichever
// caller matched it) can still recover AM/PM context from the sentence it
// came from — see extractStartEndTime's Pattern B below.
export function extractTime(timeStr: string, fullTranscript: string = ""): { time: string | null } {
  const fullText = fullTranscript.toLowerCase();

  let hour: number | null = null;
  let min = 0;
  let hasPeriod = false;
  let isPM = false;

  // Pattern 1: "9:30 AM" or "9:30 PM"
  const p1 = timeStr.match(/(\d{1,2}):(\d{2})\s*(am|pm)/i);
  if (p1) {
    hour = parseInt(p1[1]);
    min = parseInt(p1[2]);
    hasPeriod = true;
    isPM = p1[3].toLowerCase() === "pm";
  }

  // Pattern 2: "9 AM" or "9 PM" (no minutes)
  if (hour === null) {
    const p2 = timeStr.match(/(\d{1,2})\s*(am|pm)/i);
    if (p2) {
      hour = parseInt(p2[1]);
      min = 0;
      hasPeriod = true;
      isPM = p2[2].toLowerCase() === "pm";
    }
  }

  // Pattern 3: "9:30" bare
  if (hour === null) {
    const p3 = timeStr.match(/(\d{1,2}):(\d{2})/);
    if (p3) {
      hour = parseInt(p3[1]);
      min = parseInt(p3[2]);
    }
  }

  // Pattern 4: "காலை 9" or "காலை 9:30"
  if (hour === null) {
    const p4 = timeStr.match(/காலை\s*(\d{1,2})(?::(\d{2}))?/);
    if (p4) {
      hour = parseInt(p4[1]);
      min = parseInt(p4[2] || "0");
      hasPeriod = true;
      isPM = false; // காலை = morning
    }
  }

  // Pattern 5: "மாலை 5" or "மாலை 5:30"
  if (hour === null) {
    const p5 = timeStr.match(/மாலை\s*(\d{1,2})(?::(\d{2}))?/);
    if (p5) {
      hour = parseInt(p5[1]);
      min = parseInt(p5[2] || "0");
      hasPeriod = true;
      isPM = true; // மாலை = evening/PM
    }
  }

  // Pattern 6: "8 மணி" bare — check full transcript context for காலை/மாலை
  if (hour === null) {
    const p6 = timeStr.match(/(\d{1,2})\s*மணி/);
    if (p6) {
      hour = parseInt(p6[1]);
      min = 0;
      // Context from full transcript (Bug 2 fix: pass full text)
      if (fullText.includes("மாலை") || fullText.includes("evening") || fullText.includes("afternoon")) {
        hasPeriod = true;
        isPM = true;
      } else if (fullText.includes("காலை") || fullText.includes("morning")) {
        hasPeriod = true;
        isPM = false;
      }
    }
  }

  // Pattern 7: bare number with full transcript context
  if (hour === null) {
    const p7 = timeStr.match(/^(\d{1,2})$/);
    if (p7) {
      hour = parseInt(p7[1]);
      min = 0;
    }
  }

  if (hour === null) {
    return { time: null };
  }

  // Apply AM/PM conversion (Bug 1 fix)
  if (hasPeriod) {
    if (isPM && hour !== 12) {
      hour += 12;
    } else if (!isPM && hour === 12) {
      hour = 0;
    }
  }

  // Clamp to valid range
  if (hour < 0 || hour > 23) {
    return { time: null };
  }

  const timeStr2 = `${hour.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")}`;

  return { time: timeStr2 };
}

// Extract start and end times
export function extractStartEndTime(transcript: string): {
  startTime: string | null;
  endTime: string | null;
} {
  // ── Pattern A: "from X to Y" / "X to Y" / "started X ended Y" — now
  // includes முதல்/வரை as markers too.
  const fromToPattern =
    /(?:from|started?|began?|தொடங்கி|முதல்)?\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm|மணி|காலை|மாலை)?)\s*(?:to|until|till|ended?|முடிந்து|வரை|-)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm|மணி|காலை|மாலை)?)/i;

  const matchA = transcript.match(fromToPattern);
  if (matchA) {
    const startStr = matchA[1].trim();
    const endStr = matchA[2].trim();

    // Pass full transcript as context so AM/PM can be inferred
    const start = extractTime(startStr, transcript);
    const end = extractTime(endStr, transcript);

    // If end < start assume PM — e.g. "8 to 5" = 8 AM to 5 PM
    if (start.time && end.time) {
      const [sh] = start.time.split(":").map(Number);
      const [eh] = end.time.split(":").map(Number);
      if (eh < sh && eh < 12) {
        const endHour = eh + 12;
        const endMin = end.time.split(":")[1];
        return {
          startTime: start.time,
          endTime: `${endHour.toString().padStart(2, "0")}:${endMin}`,
        };
      }
    }

    return {
      startTime: start.time,
      endTime: end.time,
    };
  }

  // ── Pattern B: two time tokens anywhere in the transcript — now captures
  // காலை/மாலை context as part of the same token (Bug 2 fix).
  const timeTokenPattern = /(?:காலை|மாலை|morning|evening|afternoon)?\s*\d{1,2}(?::\d{2})?\s*(?:am|pm|மணி)?/gi;

  const allTimes = transcript.match(timeTokenPattern)?.filter((t) => /\d/.test(t));

  if (allTimes && allTimes.length >= 2) {
    // Pass full transcript as context
    const start = extractTime(allTimes[0].trim(), transcript);
    const end = extractTime(allTimes[1].trim(), transcript);

    if (start.time && end.time) {
      const [sh] = start.time.split(":").map(Number);
      const [eh] = end.time.split(":").map(Number);
      // Auto PM fix for end time
      if (eh < sh && eh < 12) {
        const endHour = eh + 12;
        const endMin = end.time.split(":")[1];
        return {
          startTime: start.time,
          endTime: `${endHour.toString().padStart(2, "0")}:${endMin}`,
        };
      }
    }

    return {
      startTime: start.time,
      endTime: end.time,
    };
  }

  return {
    startTime: null,
    endTime: null,
  };
}

// ================================
// RESULT INTERFACE
// ================================
export interface TractorKeywordResult {
  entry_type: "usage" | "diesel" | "engine_oil" | "maintenance" | null;
  // Widened to include "engine_oil": the detection loop below can legitimately
  // set this to "engine_oil" (it shares TRACTOR_MAINTENANCE_KEYWORDS with the
  // other maintenance sub-types) even though entry_type routes that case to
  // "engine_oil" rather than "maintenance" — see the priority logic below.
  maintenance_type: "gear_oil" | "hydraulic_oil" | "engine_oil" | "battery" | "tyre" | "repair" | null;
  // Usage fields
  date: string;
  start_time: string | null;
  end_time: string | null;
  purpose: string;
  // Diesel fields
  litres: number;
  amount: number;
  // Engine oil fields
  oil_brand: string;
  // Maintenance fields
  repair_type: string;
  mechanic_name: string;
  quantity: number;
  tyre_type: string;
  battery_brand: string;
  // Common
  notes: string;
  confidence: number;
  missing: string[];
}

// ================================
// MAIN PROCESSOR
// ================================
export function processTractorKeywords(transcript: string): TractorKeywordResult {
  const text = transcript.toLowerCase();
  const today = new Date().toISOString().split("T")[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

  let confidence = 0;
  const missing: string[] = [];

  // Detect entry type
  let entry_type: TractorKeywordResult["entry_type"] = null;

  const hasUsage = TRACTOR_USAGE_KEYWORDS.some((k) => text.includes(k.toLowerCase()));
  const hasDiesel = TRACTOR_DIESEL_KEYWORDS.some((k) => text.includes(k.toLowerCase()));
  const hasExpense = TRACTOR_EXPENSE_KEYWORDS.some((k) => text.includes(k.toLowerCase()));

  // Check maintenance subtypes first
  let maintenance_type: TractorKeywordResult["maintenance_type"] = null;

  for (const [type, keywords] of Object.entries(TRACTOR_MAINTENANCE_KEYWORDS)) {
    if (keywords.some((k) => text.includes(k.toLowerCase()))) {
      maintenance_type = type as TractorKeywordResult["maintenance_type"];
      break;
    }
  }

  // Priority: diesel > usage > engine_oil > maintenance
  if (hasDiesel) {
    entry_type = "diesel";
    confidence += 30;
  } else if (hasUsage) {
    entry_type = "usage";
    confidence += 30;
  } else if (maintenance_type === "engine_oil") {
    entry_type = "engine_oil";
    confidence += 30;
  } else if (maintenance_type) {
    // engine_oil is already handled by the branch above, so any
    // maintenance_type reaching here is one of the other 5 sub-types.
    entry_type = "maintenance";
    confidence += 30;
  } else if (hasExpense) {
    entry_type = "maintenance";
    confidence += 20;
  } else {
    missing.push("entry_type");
  }

  // Detect date
  let date = today;
  if (text.includes("yesterday") || text.includes("நேத்து") || text.includes("நேற்று")) {
    date = yesterday;
    confidence += 5;
  } else {
    confidence += 5;
  }

  // Extract numbers
  const numbers = extractNumbers(transcript);

  // Extract times for usage
  const { startTime, endTime } = extractStartEndTime(transcript);
  const isValidTime = (t: string | null) => t !== null && !t.includes("NaN");
  if (isValidTime(startTime)) confidence += 15;
  if (isValidTime(endTime)) confidence += 15;
  if (!startTime) missing.push("start_time");
  if (!endTime) missing.push("end_time");
  // Cap confidence when a time is missing/invalid so the Gemini fallback
  // still fires and gets a chance to correctly parse it (e.g. "1 PM to 4 PM").
  if (!isValidTime(startTime) || !isValidTime(endTime)) {
    confidence = Math.min(confidence, 55);
  }

  // Detect purpose
  let purpose = "";
  for (const [p, keywords] of Object.entries(TRACTOR_PURPOSE_KEYWORDS)) {
    if (keywords.some((k) => text.includes(k.toLowerCase()))) {
      purpose = p;
      confidence += 5;
      break;
    }
  }

  // Extract diesel values
  let litres = 0;
  let amount = 0;

  if (entry_type === "diesel") {
    // Pattern: "X litres Y rupees"
    const litreMatch = transcript.match(/(\d+(?:\.\d+)?)\s*(?:litres?|liters?|லிட்டர்)/i);
    if (litreMatch) {
      litres = parseFloat(litreMatch[1]);
      confidence += 15;
    } else if (numbers.length >= 1) {
      litres = numbers[0];
      confidence += 8;
    }

    // Amount is usually larger number
    if (numbers.length >= 2) {
      amount = Math.max(...numbers);
      if (amount === litres && numbers.length >= 2) {
        amount = numbers[1];
      }
      confidence += 10;
    } else if (numbers.length === 1 && !litreMatch) {
      amount = numbers[0];
    }

    if (!litres) missing.push("litres");
    if (!amount) missing.push("amount");
  }

  // Extract oil brand
  let oil_brand = "";
  const oilBrands = ["castrol", "servo", "gulf", "shell", "mobil", "hp", "iocl", "kcastrol", "MAK", "mak", "bharat", "veedol"];
  for (const brand of oilBrands) {
    if (text.includes(brand.toLowerCase())) {
      oil_brand = brand.toUpperCase();
      confidence += 5;
      break;
    }
  }

  // Extract repair type
  let repair_type = "";
  const repairTypes = [
    "electrical",
    "switch",
    "engine repair",
    "hydraulic repair",
    "body repair",
    "clutch",
    "brake",
    "steering",
    "மின் பழுது",
    "எஞ்சின் பழுது",
  ];
  for (const rt of repairTypes) {
    if (text.includes(rt.toLowerCase())) {
      repair_type = rt;
      confidence += 5;
      break;
    }
  }

  // Extract mechanic name
  let mechanic_name = "";
  const mechanicMatch = transcript.match(/(?:mechanic|மெக்கானிக்)\s+([A-Za-z஀-௿]+)/i);
  if (mechanicMatch) {
    mechanic_name = mechanicMatch[1];
    confidence += 5;
  }

  // Extract tyre type
  let tyre_type = "";
  const tyreMatch = transcript.match(/(?:front|rear|back|முன்|பின்)\s*(?:tyre|tire|டயர்)/i);
  if (tyreMatch) {
    tyre_type = tyreMatch[0];
    confidence += 5;
  }

  // Extract battery brand
  let battery_brand = "";
  const batteryBrands = ["exide", "amaron", "sf sonic", "luminous", "okaya", "livguard"];
  for (const brand of batteryBrands) {
    if (text.includes(brand.toLowerCase())) {
      battery_brand = brand.charAt(0).toUpperCase() + brand.slice(1);
      confidence += 5;
      break;
    }
  }

  // Extract amount for maintenance
  if (entry_type !== "diesel") {
    if (numbers.length >= 1) {
      amount = Math.max(...numbers);
      confidence += 15;
    } else {
      missing.push("amount");
    }
  }

  // Extract quantity (tyres)
  let quantity = 0;
  if (maintenance_type === "tyre") {
    const qtyMatch = transcript.match(/(\d+)\s*(?:tyre|tire|டயர்)/i);
    if (qtyMatch) {
      quantity = parseInt(qtyMatch[1]);
    } else if (numbers.length >= 2) {
      quantity = Math.min(...numbers.filter((n) => n < 10));
    }
  }

  return {
    entry_type,
    maintenance_type,
    date,
    start_time: startTime,
    end_time: endTime,
    purpose,
    litres,
    amount,
    oil_brand,
    repair_type,
    mechanic_name,
    quantity,
    tyre_type,
    battery_brand,
    notes: "",
    confidence,
    missing,
  };
}
