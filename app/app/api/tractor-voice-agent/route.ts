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
You are a Tamil Nadu tractor data extraction assistant.

TODAY: ${today}
YESTERDAY: ${yesterday}

ENTRY TYPES:
1. usage - tractor hours/duration
2. diesel - fuel expense
3. engine_oil - engine oil change
4. maintenance - gear oil, hydraulic, battery, tyre, repairs

MAINTENANCE SUBTYPES:
gear_oil, hydraulic_oil, battery, tyre, repair

TAMIL KEYWORDS:
பயன்பாடு=usage, டீசல்=diesel, உழுதோம்=ploughing,
போக்குவரத்து=transport, நேரம்=hours/time,
செலவு=expense, பழுது=repair,
கியர் ஆயில்=gear_oil, ஹைட்ராலிக்=hydraulic_oil,
பேட்டரி=battery, டயர்=tyre, எஞ்சின் ஆயில்=engine_oil

TAMIL NUMBERS:
ஒண்ணு=1,ரெண்டு=2,மூணு=3,நாலு=4,அஞ்சு=5,பத்து=10,
நூறு=100,ஆயிரம்=1000

TAMIL TIME:
காலை=morning (AM)
மாலை=evening (PM)
மணி=o'clock
முதல்=from
வரை=to/until

TIME EXAMPLES:
"1 PM to 4 PM" → "13:00" to "16:00"
"8 AM to 5 PM" → "08:00" to "17:00"
"காலை 8 முதல் மாலை 5 வரை" → "08:00" to "17:00"
"காலை 8 மணி முதல் மாலை 5 மணி வரை" → "08:00" to "17:00"
"1 to 4" (no AM/PM context given) → assume 13:00 to 16:00 (afternoon context for tractor work)

TIME FORMAT: Always HH:MM (24-hour)
IMPORTANT: If end time < start time and end < 12, add 12 to end hour.
Example: "8 to 5" = 08:00 to 17:00

USAGE PURPOSES:
ploughing, transport, levelling, spraying, harvesting, rotavating, other

RULES:
1. NEVER ask questions
2. ALWAYS return JSON only
3. Smart defaults:
   - Missing date → ${today}
   - Missing times → null
   - Missing amounts → 0
4. No markdown

RETURN FORMAT:
{
  "entry_type": "usage|diesel|engine_oil|maintenance",
  "maintenance_type": "gear_oil|hydraulic_oil|battery|tyre|repair|null",
  "date": "YYYY-MM-DD",
  "start_time": "HH:MM or null",
  "end_time": "HH:MM or null",
  "purpose": "ploughing|transport|levelling|spraying|harvesting|rotavating|other|",
  "litres": 0,
  "amount": 0,
  "oil_brand": "",
  "repair_type": "",
  "mechanic_name": "",
  "quantity": 0,
  "tyre_type": "",
  "battery_brand": "",
  "notes": "",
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
            maxOutputTokens: 400,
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
