// Top-level import - NOT require()
import { extractNumbers } from "./voiceKeywords";

// Re-export for convenience
export { extractNumbers };

// ================================
// CROP TYPE DETECTION
// ================================
export const CROP_KEYWORDS: Record<string, string[]> = {
  coconut: ["coconut", "தேங்காய்", "தேங்காய்கள்", "coconuts", "copra", "கொப்பரை"],
  sugarcane: ["sugarcane", "கரும்பு", "sugar cane", "cane", "கரும்புகள்"],
  turmeric: [
    "turmeric",
    "மஞ்சள்",
    "haldi",
    "மஞ்சள் கிழங்கு",
    "bulb turmeric",
    "finger turmeric",
    "மஞ்சள் பயிர்",
  ],
  ellu: ["ellu", "எள்ளு", "sesame", "gingelly", "எள்"],
  kuchi_kilangu: ["kuchi kilangu", "குச்சிக்கிழங்கு", "yam", "kilangu", "கிழங்கு"],
  onion: ["onion", "வெங்காயம்", "onions", "வெங்காயங்கள்", "shallot"],
  fodder_corn: [
    "fodder corn",
    "சோளம்",
    "corn",
    "fodder",
    "maize",
    "மக்காச்சோளம்",
    "cutting",
    "வெட்டினோம்",
  ],
  nell: ["nell", "நெல்", "rice", "paddy", "அரிசி", "நெல்லு", "சம்பா", "சன்னா"],
  groundnut: ["groundnut", "கடலை", "peanut", "நிலக்கடலை", "groundnuts", "கடலைகள்"],
};

// ================================
// ENTRY TYPE KEYWORDS
// ================================
export const CROP_INCOME_KEYWORDS = [
  "sold",
  "sale",
  "income",
  "விற்றோம்",
  "விற்பனை",
  "வருமானம்",
  "கிடைத்தது",
  "market",
  "சந்தையில்",
  "buyer",
  "வாங்கினார்",
];

export const CROP_EXPENSE_KEYWORDS = [
  "expense",
  "spent",
  "paid",
  "cost",
  "செலவு",
  "ரூபாய்",
  "கொடுத்தோம்",
  "வாங்கினோம்",
  "labour",
  "கூலி",
];

export const FERTILIZER_KEYWORDS = [
  "fertilizer",
  "urea",
  "dap",
  "npk",
  "உரம்",
  "யூரியா",
  "போட்டோம்",
  "applied",
  "இட்டோம்",
  "nitrogen",
  "potash",
  "phosphate",
];

export const WEED_KEYWORDS = [
  "weed",
  "weeding",
  "களை",
  "களை எடுத்தல்",
  "weed removal",
  "weeds removed",
];

// ================================
// TURMERIC SUBSECTION KEYWORDS
// ================================
export const TURMERIC_SUBSECTION_KEYWORDS: Record<string, string[]> = {
  A1: ["land preparation", "நிலம் தயாரிப்பு", "ploughing", "உழுதோம்", "tilling", "land prep"],
  A2: ["drip", "drip irrigation", "சொட்டு நீர்", "irrigation repair", "pipe repair", "drip repair"],
  A3: ["seed", "rhizome", "விதை", "கிழங்கு வாங்கினோம்", "seed purchase", "planting material"],
  A4: [
    "fertilizer",
    "urea",
    "dap",
    "உரம்",
    "யூரியா",
    "fertilizer applied",
    "உரம் போட்டோம்",
    "npk",
    "potash",
  ],
  A5: ["weed", "weeding", "களை", "weed removal", "weeding operations", "களை எடுத்தல்"],
  B1: ["leaf removal", "இலை எடுத்தல்", "leaves removed", "leaf cutting", "இலை வெட்டினோம்"],
  B2: ["harvesting", "அறுவடை", "harvest workers", "harvested", "அறுவடை செய்தோம்", "digging"],
  B3: ["boiling", "processing", "கொதிக்க வைத்தோம்", "boiled", "drums", "bulb drums", "finger drums"],
  B4: ["drying", "உலர்த்துதல்", "drying days", "dried", "உலர்த்தினோம்", "sun drying"],
  B5: ["polishing", "பாலிஷ்", "polished", "polishing cost", "polishing machine"],
  B6: ["packing", "packing bags", "பேக்கிங்", "bags", "packed", "பேக் செய்தோம்", "sacks"],
  B7: [
    "transport",
    "transportation",
    "போக்குவரத்து",
    "lorry",
    "truck",
    "loading",
    "vehicle",
    "delivery",
  ],
};

// ================================
// EXPENSE CATEGORY KEYWORDS
// ================================
export const EXPENSE_CATEGORY_KEYWORDS: Record<string, string[]> = {
  seeds: ["seed", "விதை", "seeds", "planting material"],
  fertilizer: ["fertilizer", "urea", "dap", "npk", "உரம்", "யூரியா", "potash"],
  labour: ["labour", "labor", "workers", "கூலி", "ஆள்கள்", "wages"],
  land_preparation: ["land prep", "ploughing", "tilling", "நிலம் தயாரிப்பு"],
  irrigation: ["irrigation", "water", "drip", "நீர்ப்பாசனம்", "pipe"],
  transport: ["transport", "lorry", "vehicle", "போக்குவரத்து", "truck"],
  machinery_repair: ["machinery", "repair", "machine", "இயந்திர பழுது"],
  miscellaneous: ["misc", "other", "மற்றவை", "இதர செலவு"],
};

// ================================
// NELL EXPENSE KEYWORDS
// ================================
export const NELL_EXPENSE_KEYWORDS: Record<string, string[]> = {
  land_preparation: ["land preparation", "நிலம் தயாரிப்பு", "ploughing"],
  seed_expense: ["seed", "விதை", "paddy seed"],
  nursery: ["nursery", "நாற்றங்கால்", "seedling", "seedbed"],
  transplantation: ["transplantation", "நடவு", "planting", "நடவு கூலி"],
  weed_removal: ["weed removal", "களை எடுத்தல்", "weeding"],
  harvesting: ["harvesting", "அறுவடை", "harvest expense", "combine"],
  straw_rolling: ["straw rolling", "வைக்கோல் சுருட்டு", "straw rolls"],
  straw_transport: ["straw transport", "வைக்கோல் போக்குவரத்து"],
  straw_arrangement: ["straw arrangement", "வைக்கோல் அடுக்கு"],
  transportation: ["transportation", "போக்குவரத்து", "lorry"],
  misc_labor: ["misc labor", "இதர கூலி", "miscellaneous labour"],
};

// ================================
// GROUNDNUT EXPENSE KEYWORDS
// ================================
export const GROUNDNUT_EXPENSE_KEYWORDS: Record<string, string[]> = {
  land_preparation: ["land preparation", "நிலம் தயாரிப்பு"],
  drip_irrigation_repair: ["drip repair", "சொட்டு நீர் பழுது", "drip irrigation repair"],
  seed_purchase: ["seed purchase", "விதை வாங்கினோம்", "seeds bought", "seed"],
  weed_removal: ["weed removal", "களை எடுத்தல்"],
  fertilizer: ["fertilizer", "உரம்", "urea"],
  harvesting: ["harvesting", "கடலை அறுவடை", "groundnut harvest", "digging"],
  drying_bagging: ["drying bagging", "உலர்த்துதல்", "drying", "bagging", "bags"],
  dry_leaf_rolling: ["dry leaf rolling", "உலர் இலை சுருட்டு", "leaf rolls", "rolling", "rolls"],
};

// ================================
// RESULT INTERFACE
// ================================
export interface CropKeywordResult {
  crop_type: string | null;
  entry_type: "income" | "expense" | "fertilizer" | "weed" | null;
  sub_type: string | null;
  date: string;
  amount: number;
  quantity: number;
  unit: string;
  rate_per_unit: number;
  buyer_name: string;
  expense_category: string;
  fertilizer_name: string;
  crop_month: number;
  growth_stage: string;
  quantity_unit: "kg" | "ton";
  number_of_rolls: number;
  rate_per_roll: number;
  confidence: number;
  missing: string[];
}

// ================================
// MAIN PROCESSOR
// ================================
export function processCropKeywords(transcript: string): CropKeywordResult {
  const text = transcript.toLowerCase();
  const today = new Date().toISOString().split("T")[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

  let confidence = 0;
  const missing: string[] = [];

  // Detect crop type
  let crop_type: string | null = null;
  for (const [crop, keywords] of Object.entries(CROP_KEYWORDS)) {
    if (keywords.some((k) => text.includes(k.toLowerCase()))) {
      crop_type = crop;
      confidence += 30;
      break;
    }
  }
  if (!crop_type) missing.push("crop_type");

  // Detect entry type
  let entry_type: CropKeywordResult["entry_type"] = null;
  let sub_type: string | null = null;

  const hasIncome = CROP_INCOME_KEYWORDS.some((k) => text.includes(k.toLowerCase()));
  const hasExpense = CROP_EXPENSE_KEYWORDS.some((k) => text.includes(k.toLowerCase()));
  const hasFertilizer = FERTILIZER_KEYWORDS.some((k) => text.includes(k.toLowerCase()));
  const hasWeed = WEED_KEYWORDS.some((k) => text.includes(k.toLowerCase()));

  if (hasIncome && !hasExpense) {
    entry_type = "income";
    confidence += 20;
  } else if (hasFertilizer) {
    entry_type = "fertilizer";
    confidence += 20;
  } else if (hasWeed) {
    entry_type = "weed";
    confidence += 20;
  } else if (hasExpense) {
    entry_type = "expense";
    confidence += 20;
  } else {
    missing.push("entry_type");
  }

  // Detect turmeric subsection
  if (crop_type === "turmeric" && (entry_type === "expense" || entry_type === "fertilizer" || entry_type === "weed")) {
    for (const [key, keywords] of Object.entries(TURMERIC_SUBSECTION_KEYWORDS)) {
      if (keywords.some((k) => text.includes(k.toLowerCase()))) {
        sub_type = key;
        confidence += 10;
        if (key === "A4") entry_type = "fertilizer";
        if (key === "A5") entry_type = "weed";
        break;
      }
    }
    if (!sub_type) sub_type = "A1";
  }

  // Detect nell expense
  if (crop_type === "nell" && entry_type === "expense") {
    for (const [type, keywords] of Object.entries(NELL_EXPENSE_KEYWORDS)) {
      if (keywords.some((k) => text.includes(k.toLowerCase()))) {
        sub_type = type;
        confidence += 10;
        break;
      }
    }
  }

  // Detect groundnut expense
  if (crop_type === "groundnut" && entry_type === "expense") {
    for (const [type, keywords] of Object.entries(GROUNDNUT_EXPENSE_KEYWORDS)) {
      if (keywords.some((k) => text.includes(k.toLowerCase()))) {
        sub_type = type;
        confidence += 10;
        break;
      }
    }
    if (!sub_type) sub_type = "land_preparation";
  }

  // Generic expense category
  let expense_category = "miscellaneous";
  if (entry_type === "expense" && crop_type !== "turmeric" && crop_type !== "groundnut" && crop_type !== "nell") {
    for (const [cat, keywords] of Object.entries(EXPENSE_CATEGORY_KEYWORDS)) {
      if (keywords.some((k) => text.includes(k.toLowerCase()))) {
        expense_category = cat;
        confidence += 10;
        break;
      }
    }
  }

  // Detect date
  let date = today;
  if (text.includes("yesterday") || text.includes("நேத்து") || text.includes("நேற்று")) {
    date = yesterday;
    confidence += 5;
  } else {
    confidence += 5;
  }

  // Extract numbers using top-level imported function
  const numbers = extractNumbers(transcript);

  let amount = 0;
  let quantity = 0;
  let rate_per_unit = 0;

  if (entry_type === "income") {
    if (numbers.length >= 2) {
      quantity = numbers[0];
      rate_per_unit = numbers[1];
      amount = quantity * rate_per_unit;
      confidence += 20;
    } else if (numbers.length === 1) {
      amount = numbers[0];
      confidence += 10;
    }
  } else {
    if (numbers.length >= 1) {
      amount = Math.max(...numbers);
      confidence += 20;
    } else {
      missing.push("amount");
    }
  }

  // Extract fertilizer name
  let fertilizer_name = "";
  const fertNames = [
    "urea",
    "dap",
    "npk",
    "potash",
    "phosphate",
    "nitrogen",
    "calcium",
    "யூரியா",
    "zinc",
    "boron",
    "micronutrient",
    "complex",
  ];
  for (const name of fertNames) {
    if (text.includes(name.toLowerCase())) {
      fertilizer_name = name.toUpperCase();
      break;
    }
  }

  // Extract crop month
  let crop_month = 0;
  const monthMatch = transcript.match(/month\s*(\d+)|(\d+)\s*month/i);
  if (monthMatch) {
    crop_month = parseInt(monthMatch[1] || monthMatch[2]) || 0;
  }

  // Extract growth stage
  let growth_stage = "";
  const stages = ["germination", "vegetative", "flowering", "pegging", "pod development", "maturity"];
  for (const stage of stages) {
    if (text.includes(stage)) {
      growth_stage = stage;
      break;
    }
  }

  // Extract unit
  let unit = "kg";
  if (text.includes("ton") || text.includes("டன்")) {
    unit = "ton";
  } else if (text.includes("nos") || text.includes("எண்ணிக்கை")) {
    unit = "nos";
  } else if (text.includes("litre") || text.includes("லிட்டர்")) {
    unit = "litre";
  }

  // Extract rolls (groundnut)
  let number_of_rolls = 0;
  let rate_per_roll = 0;
  if (sub_type === "dry_leaf_rolling") {
    const rollMatch = transcript.match(/(\d+)\s*(?:rolls?|சுருள்)/i);
    if (rollMatch) {
      number_of_rolls = parseInt(rollMatch[1]);
    }
    if (numbers.length >= 2) {
      rate_per_roll = Math.min(...numbers.filter((n) => n > 0));
      amount = number_of_rolls * rate_per_roll;
    }
  }

  // Extract buyer name
  let buyer_name = "";
  const buyerMatch = transcript.match(/(?:to|buyer|வாங்கினார்|sold to)\s+([A-Za-z஀-௿]+)/i);
  if (buyerMatch) {
    buyer_name = buyerMatch[1];
  }

  return {
    crop_type,
    entry_type,
    sub_type,
    date,
    amount,
    quantity,
    unit,
    rate_per_unit,
    buyer_name,
    expense_category,
    fertilizer_name,
    crop_month,
    growth_stage,
    quantity_unit: unit === "ton" ? "ton" : "kg",
    number_of_rolls,
    rate_per_roll,
    confidence,
    missing,
  };
}
