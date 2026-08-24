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

// Extract time in HH:MM format from Tamil/English speech
export function extractTime(transcript: string): { time: string | null; period: string } {
  const text = transcript.toLowerCase();

  // Pattern: "9 AM", "9:30 AM", "9 மணி", "காலை 9"
  const timePatterns = [
    // 12-hour with AM/PM
    /(\d{1,2}):(\d{2})\s*(am|pm)/i,
    /(\d{1,2})\s*(am|pm)/i,
    // 24-hour
    /(\d{1,2}):(\d{2})/,
    // Tamil patterns
    /காலை\s*(\d{1,2})(?::(\d{2}))?/,
    /மாலை\s*(\d{1,2})(?::(\d{2}))?/,
    /(\d{1,2})\s*மணி/,
  ];

  for (const pattern of timePatterns) {
    const match = transcript.match(pattern);
    if (match) {
      let hour = parseInt(match[1]);
      const min = parseInt(match[2] || "0");
      const period = match[3]?.toLowerCase() || "";

      // Handle AM/PM
      if (period === "pm" && hour !== 12) {
        hour += 12;
      } else if (period === "am" && hour === 12) {
        hour = 0;
      }

      // Handle Tamil morning/evening
      if (text.includes("மாலை") || text.includes("evening") || text.includes("afternoon")) {
        if (hour < 12) hour += 12;
      }

      const timeStr = `${hour.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")}`;

      return {
        time: timeStr,
        period: text.includes("மாலை") ? "evening" : "morning",
      };
    }
  }

  return { time: null, period: "" };
}

// Extract start and end times
export function extractStartEndTime(transcript: string): {
  startTime: string | null;
  endTime: string | null;
} {
  // Look for "from X to Y" pattern
  const fromToPattern =
    /(?:from|started?|began?|தொடங்கி)\s*(\d{1,2}(?::\d{2})?(?:\s*(?:am|pm))?)\s*(?:to|until|till|ended?|முடிந்து|வரை)\s*(\d{1,2}(?::\d{2})?(?:\s*(?:am|pm))?)/i;

  const match = transcript.match(fromToPattern);
  if (match) {
    const startStr = match[1];
    const endStr = match[2];

    const start = extractTime(startStr);
    const end = extractTime(endStr);

    return {
      startTime: start.time,
      endTime: end.time,
    };
  }

  // Try to find two separate times
  const allTimes = transcript.match(/\d{1,2}(?::\d{2})?\s*(?:am|pm|மணி)/gi);
  if (allTimes && allTimes.length >= 2) {
    const start = extractTime(allTimes[0]);
    const end = extractTime(allTimes[1]);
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
  if (startTime) confidence += 15;
  if (endTime) confidence += 15;
  if (!startTime) missing.push("start_time");
  if (!endTime) missing.push("end_time");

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
