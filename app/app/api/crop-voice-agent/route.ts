import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { transcript } = await req.json();

    if (!transcript?.trim()) {
      return NextResponse.json({ error: "No transcript" }, { status: 400 });
    }

    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    if (!GEMINI_API_KEY) {
      return NextResponse.json({ error: "API key missing" }, { status: 500 });
    }

    const today = new Date().toISOString().split("T")[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

    const prompt = `
You are a Tamil Nadu farm crop data extraction assistant.

TODAY: ${today}
YESTERDAY: ${yesterday}

SUPPORTED CROP TYPES:
coconut, sugarcane, turmeric, ellu, kuchi_kilangu, onion, fodder_corn, nell, groundnut

SUPPORTED ENTRY TYPES:
income, expense, fertilizer, weed

TAMIL CROP NAMES:
தேங்காய்=coconut, கரும்பு=sugarcane, மஞ்சள்=turmeric, எள்ளு=ellu,
குச்சிக்கிழங்கு=kuchi_kilangu, வெங்காயம்=onion, சோளம்=fodder_corn,
நெல்=nell, கடலை=groundnut

TAMIL NUMBERS:
ஒண்ணு=1,ரெண்டு=2,மூணு=3,நாலு=4,அஞ்சு=5,பத்து=10,
நூறு=100,ஆயிரம்=1000,நாலரை=4.5,ரெண்டரை=2.5

TIME:
இன்று/today=${today}
நேத்து/yesterday=${yesterday}

TURMERIC SUBSECTIONS:
A1=land_preparation, A2=drip_irrigation, A3=seed_purchase,
A4=fertilizer, A5=weeding, B1=leaf_removal, B2=harvesting,
B3=boiling, B4=drying, B5=polishing, B6=packing, B7=transportation

NELL EXPENSE TYPES:
land_preparation, seed_expense, nursery, transplantation,
weed_removal, harvesting, straw_rolling, straw_transport,
straw_arrangement, transportation, misc_labor

GROUNDNUT EXPENSE TYPES:
land_preparation, drip_irrigation_repair, seed_purchase,
weed_removal, fertilizer, harvesting, drying_bagging, dry_leaf_rolling

GENERIC EXPENSE CATEGORIES:
seeds, fertilizer, labour, land_preparation, irrigation,
transport, machinery_repair, miscellaneous

RULES:
1. NEVER ask questions
2. ALWAYS return JSON only
3. Use defaults:
   - Missing date → ${today}
   - Missing crop → null
   - Missing amount → 0
4. No markdown, no explanation

RETURN FORMAT:
{
  "crop_type": "coconut|sugarcane|turmeric|ellu|kuchi_kilangu|onion|fodder_corn|nell|groundnut|null",
  "entry_type": "income|expense|fertilizer|weed",
  "sub_type": "A1-A5|B1-B7|nell_type|groundnut_type|null",
  "date": "YYYY-MM-DD",
  "amount": 0,
  "quantity": 0,
  "unit": "kg|ton|nos|litre|bags",
  "rate_per_unit": 0,
  "buyer_name": "",
  "expense_category": "seeds|fertilizer|labour|land_preparation|irrigation|transport|machinery_repair|miscellaneous",
  "fertilizer_name": "",
  "crop_month": 0,
  "growth_stage": "",
  "number_of_rolls": 0,
  "rate_per_roll": 0,
  "quantity_unit": "kg|ton",
  "start_date": "",
  "end_date": "",
  "workers_per_day": 0,
  "cost_per_day": 0,
  "workers_count": 0,
  "cost_per_worker": 0,
  "bulb_qty": 0,
  "finger_qty": 0,
  "bulb_price": 0,
  "finger_price": 0,
  "small_coconuts": 0,
  "large_coconuts": 0,
  "small_price": 0,
  "large_price": 0,
  "quantity_tons": 0,
  "rate_per_ton": 0,
  "market_name": "",
  "bulb_drums": 0,
  "finger_drums": 0,
  "drying_days": 0,
  "labour_cost": 0,
  "polishing_cost": 0,
  "bulb_bags": 0,
  "finger_bags": 0,
  "packing_material_cost": 0,
  "loading_cost": 0,
  "transport_cost": 0,
  "confidence": 0.0
}

Voice input: "${transcript}"
`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-lite:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 600,
          },
        }),
      }
    );

    const data = await response.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";

    const clean = rawText.replace(/```json/g, "").replace(/```/g, "").trim();

    try {
      const parsed = JSON.parse(clean);
      return NextResponse.json({
        success: true,
        result: parsed,
      });
    } catch {
      return NextResponse.json({
        success: false,
        error: "Parse error",
      });
    }
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
