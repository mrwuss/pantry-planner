import {
  GROCERY_CATEGORIES,
  GroceryCategory,
  KitchenProfile,
  LocalSettings,
  MealHistoryEntry,
  MealPlanData,
  PantryData,
  PlannedMeal,
  ScanResultDraft,
  StockLevel,
} from "../types/models";
import { isPotentialBlend, normalizeBlendKey, validateMealAgainstProfile } from "./safety";

export interface CompressedPhoto {
  mimeType: "image/jpeg";
  data: string;
  previewUrl: string;
}

export async function compressImageToJpegBase64(
  file: File,
  maxDim = 1600,
  quality = 0.82
): Promise<CompressedPhoto> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not load image ${file.name}`));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 600) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const base64 = dataUrl.split(",")[1] || "";
    return {
      mimeType: "image/jpeg",
      data: base64,
      previewUrl: dataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function callGeminiJson<T>(
  settings: LocalSettings,
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  temperature = 0.2
): Promise<T> {
  if (!settings.geminiApiKey.trim()) {
    throw new Error("Gemini API key is missing. Add it under Kitchen → Connection & Pairing.");
  }
  const model = settings.geminiModel.trim() || "gemini-flash-latest";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature,
      },
    }),
  });

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(json.error?.message || `Gemini HTTP ${res.status}`);
  }

  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
  }
  return JSON.parse(rawText) as T;
}

export async function testGeminiConnection(settings: LocalSettings): Promise<string> {
  const res = await callGeminiJson<{ status: string }>(
    settings,
    [{ text: 'Reply with exact JSON {"status":"ok"}' }],
    0
  );
  return `Gemini connected (${settings.geminiModel}): ${res.status || "ok"}`;
}

function coerceCategory(cat?: string): GroceryCategory {
  if (cat && (GROCERY_CATEGORIES as string[]).includes(cat)) {
    return cat as GroceryCategory;
  }
  return "Other";
}

function coerceLevel(lvl?: string): StockLevel {
  if (lvl === "full" || lvl === "medium" || lvl === "low" || lvl === "out") return lvl;
  return "full";
}

interface GeminiScanResponse {
  identified?: Array<{
    name: string;
    category?: string;
    quantity?: number;
    unit?: string;
    packageSize?: string;
    level?: string;
    isFreezerMeat?: boolean;
    confidence?: "high" | "medium" | "low";
    needsSafetyCheck?: boolean;
    safetyReason?: string;
    matchedExistingId?: string;
    notes?: string;
  }>;
  obscured?: Array<{
    guess: string;
    locationHint?: string;
    category?: string;
    quantity?: number;
    unit?: string;
    level?: string;
  }>;
  ignoredNonFood?: string[];
}

export async function scanKitchenPhotos(
  settings: LocalSettings,
  photos: CompressedPhoto[],
  zone: string,
  profile: KitchenProfile,
  existingPantry: PantryData
): Promise<ScanResultDraft> {
  const existingInZone = existingPantry.items
    .filter((i) => i.zone === zone)
    .map((i) => ({ id: i.id, name: i.name, quantity: i.quantity, unit: i.unit }));

  const prompt = `You are scanning kitchen storage photos for a personal household pantry tracker.
Storage zone being photographed: "${zone}".
Household dietary restrictions (for flagging seasoning blends/sauces/mixes that might hide banned ingredients):
- Banned: ${profile.hardExclusions.join(", ")}
- Cooked-only: ${profile.cookedOnly.join(", ")}
- Household context: ${profile.householdNotes}

Existing items already logged in "${zone}" (match matchedExistingId when the photo clearly shows the same item so we update rather than duplicate):
${JSON.stringify(existingInZone)}

Instructions:
1. Extract every clearly identifiable food, spice, condiment, or meat package across all attached photos (deduplicating across angles).
2. For deep freezer photos, identify the meat cut (e.g. "Ground Beef", "Ground Pork (not sausage)", "Beef Chuck Roast", "Pork Ribs", "Beef Brisket"), count visible packages as quantity, set unit="pack", estimate packageSize (e.g. "~1 lb", "~3 lb"), and set isFreezerMeat=true.
3. For spice blends, rubs, marinades, sauces, broths, or mixes where onion powder, rosemary, or cloves might be hidden in ingredients, set needsSafetyCheck=true and explain briefly in safetyReason.
4. Put partially hidden, backward-facing, or unreadable containers in "obscured" instead of guessing with false confidence.
5. Put obvious non-food items (Ziploc boxes, foil, toothpicks, paper towels) in "ignoredNonFood".
6. Allowed categories: ${GROCERY_CATEGORIES.join(", ")}.

Return strict JSON with this exact shape:
{
  "identified": [
    {
      "name": "string",
      "category": "one of allowed categories",
      "quantity": 1,
      "unit": "pack | jar | bottle | can | bag | lb | container",
      "packageSize": "optional size like 32 oz or ~1 lb",
      "level": "full | medium | low",
      "isFreezerMeat": false,
      "confidence": "high | medium | low",
      "needsSafetyCheck": false,
      "safetyReason": "string",
      "matchedExistingId": "optional existing id or empty string",
      "notes": "optional short note"
    }
  ],
  "obscured": [
    {
      "guess": "best description",
      "locationHint": "where in photo",
      "category": "one of allowed categories",
      "quantity": 1,
      "unit": "container",
      "level": "medium"
    }
  ],
  "ignoredNonFood": ["string"]
}`;

  const parts = [
    ...photos.map((p) => ({ inlineData: { mimeType: p.mimeType, data: p.data } })),
    { text: prompt },
  ];

  const raw = await callGeminiJson<GeminiScanResponse>(settings, parts, 0.15);

  const identified = (raw.identified || []).map((item, idx) => {
    const category = coerceCategory(item.category);
    const blendKey = normalizeBlendKey(item.name);
    const priorVerdict = existingPantry.verifiedBlends[blendKey];
    let safetyStatus: "safe" | "banned" | "needs-check" = "safe";
    let safetyReason = item.safetyReason || "";

    if (priorVerdict) {
      safetyStatus = priorVerdict.status;
      safetyReason = priorVerdict.note || `Saved ruling: ${priorVerdict.status}`;
    } else if (item.needsSafetyCheck || isPotentialBlend(item.name, category)) {
      safetyStatus = "needs-check";
      if (!safetyReason) {
        safetyReason = "Verify label once for onion powder, rosemary, or cloves.";
      }
    }

    return {
      tempId: `scan-${Date.now()}-${idx}`,
      include: safetyStatus !== "banned",
      name: item.name,
      category,
      quantity: Math.max(1, Number(item.quantity) || 1),
      unit: item.unit || (item.isFreezerMeat ? "pack" : "item"),
      packageSize: item.packageSize || "",
      level: coerceLevel(item.level),
      isFreezerMeat: Boolean(item.isFreezerMeat || zone.toLowerCase().includes("freezer")),
      confidence: item.confidence || "medium",
      safetyStatus,
      safetyReason,
      matchedExistingId: item.matchedExistingId || undefined,
      notes: item.notes || "",
    };
  });

  const obscured = (raw.obscured || []).map((obs, idx) => ({
    tempId: `obs-${Date.now()}-${idx}`,
    include: false,
    guess: obs.guess,
    locationHint: obs.locationHint || "",
    category: coerceCategory(obs.category),
    quantity: Math.max(1, Number(obs.quantity) || 1),
    unit: obs.unit || "container",
    level: coerceLevel(obs.level),
  }));

  return {
    zone,
    identified,
    obscured,
    ignoredNonFood: raw.ignoredNonFood || [],
  };
}

interface GeminiMealPlanResponse {
  meals: Array<{
    dayLabel: string;
    title: string;
    proteinCut: string;
    freezerZone?: string;
    needsThaw: boolean;
    thawReminder?: string;
    servings: number;
    cookTimeLow: string;
    cookTimeHigh?: string;
    prepMinutes: number;
    summary: string;
    ingredients: Array<{
      name: string;
      amount: string;
      category: string;
      fromPantryItemId?: string;
      haveOnHand: boolean;
      sparkyNote?: string;
    }>;
    steps: string[];
  }>;
}

function buildMealPrompt(
  profile: KitchenProfile,
  pantry: PantryData,
  recentHistory: MealHistoryEntry[],
  nights: number,
  extraRequest?: string
): string {
  const usablePantry = pantry.items
    .filter((i) => i.level !== "out" && i.quantity > 0 && i.safetyStatus !== "banned")
    .map((i) => ({
      id: i.id,
      name: i.name,
      zone: i.zone,
      category: i.category,
      quantity: i.quantity,
      unit: i.unit,
      packageSize: i.packageSize,
      level: i.level,
      isFreezerMeat: i.isFreezerMeat,
    }));

  const recent = recentHistory.slice(0, 14).map((h) => `${h.title} (${h.proteinCut})`);

  return `Create a ${nights}-night dinner meal plan for a two-person household.

STRICT NON-NEGOTIABLE RULES:
1. Cooking method: STRICTLY slow-cooker / Crock-Pot recipes ONLY. Every dinner must cook in a slow cooker.
2. Servings: ${profile.defaultServings} servings per meal (dinner for two plus leftovers).
3. HARD EXCLUSIONS — NEVER include in any ingredient, spice blend, broth, or step:
   ${profile.hardExclusions.join(", ")}
   (Also no shallots, no French onion soup mix, no garlic-and-herb blends containing rosemary, and no cloves/allspice/nutmeg/potpourri-style spices.)
4. COOKED-ONLY RULES — Only include when fully cooked inside the slow cooker (NEVER raw or as raw garnish):
   ${profile.cookedOnly.join(", ")}
5. Meat & Freezer Rotation:
   - Prefer freezer meat already in inventory when available (${profile.preferFreezerMeat ? "YES" : "NO"}).
   - Vary protein cuts and flavor profiles across all ${nights} nights (do not repeat the same protein cut or sauce profile back-to-back).
   - Never suggest sausage if ground pork is used; keep ground pork as seasoned un-cased ground pork or pork dishes without fennel/sage sausage flavor unless requested.
   - Set needsThaw=true and a helpful thawReminder (e.g., "Move from Freezer 1 to fridge the night before") whenever meat is pulled from a freezer zone.
6. Pantry Matching:
   - Check the pantry inventory below. When an ingredient is already in the pantry (in enough quantity), set haveOnHand=true and include its exact fromPantryItemId.
   - When an ingredient must be bought for Friday Walmart pickup, set haveOnHand=false and give a clean, Walmart-Sparky-friendly name & quantity (e.g., name="baby gold potatoes", amount="1.5 lb", sparkyNote="Great Value fine").
7. Household Notes:
   ${profile.householdNotes}
${extraRequest ? `\n8. Specific Request for this week: ${extraRequest}\n` : ""}
Recent meals cooked (avoid repeating right away):
${recent.length ? recent.join("; ") : "None yet."}

Current Pantry & Deep Freezer Inventory:
${JSON.stringify(usablePantry)}

Return strict JSON:
{
  "meals": [
    {
      "dayLabel": "Monday",
      "title": "Slow Cooker ...",
      "proteinCut": "Beef Chuck Roast",
      "freezerZone": "Freezer 1",
      "needsThaw": true,
      "thawReminder": "Move roast to fridge Sunday night",
      "servings": ${profile.defaultServings},
      "cookTimeLow": "8 hrs on Low",
      "cookTimeHigh": "4-5 hrs on High",
      "prepMinutes": 15,
      "summary": "Short appetizing 1-sentence description.",
      "ingredients": [
        {
          "name": "boneless beef chuck roast",
          "amount": "3 lb",
          "category": "Meat",
          "fromPantryItemId": "optional-pantry-id",
          "haveOnHand": true,
          "sparkyNote": "optional note for buying"
        }
      ],
      "steps": ["Step 1...", "Step 2..."]
    }
  ]
}`;
}

function hydrateMeals(
  rawMeals: GeminiMealPlanResponse["meals"],
  defaultServings: number
): PlannedMeal[] {
  return rawMeals.map((m, idx) => ({
    id: `meal-${Date.now()}-${idx}`,
    dayLabel: m.dayLabel || `Night ${idx + 1}`,
    title: m.title,
    proteinCut: m.proteinCut || "Mixed",
    freezerZone: m.freezerZone || undefined,
    needsThaw: Boolean(m.needsThaw),
    thawed: false,
    thawReminder: m.thawReminder || (m.needsThaw ? "Move from freezer to fridge the night before" : undefined),
    servings: Number(m.servings) || defaultServings,
    cookTimeLow: m.cookTimeLow || "7-8 hrs on Low",
    cookTimeHigh: m.cookTimeHigh || undefined,
    prepMinutes: Number(m.prepMinutes) || 15,
    summary: m.summary || "",
    ingredients: (m.ingredients || []).map((ing) => ({
      name: ing.name,
      amount: ing.amount || "",
      category: coerceCategory(ing.category),
      fromPantryItemId: ing.fromPantryItemId || undefined,
      haveOnHand: Boolean(ing.haveOnHand),
      sparkyNote: ing.sparkyNote || undefined,
    })),
    steps: m.steps || [],
    status: "planned",
  }));
}

async function guardAndRepairMeals(
  settings: LocalSettings,
  meals: PlannedMeal[],
  profile: KitchenProfile
): Promise<PlannedMeal[]> {
  const flagged = meals
    .map((meal) => ({ meal, check: validateMealAgainstProfile(meal, profile) }))
    .filter((entry) => !entry.check.ok);

  if (flagged.length === 0) return meals;

  const repairPrompt = `Some generated recipes violated the household's strict safety rules:
${flagged
  .map((f) => `- "${f.meal.title}": ${f.check.violations.join("; ")}`)
  .join("\n")}

Hard exclusions: ${profile.hardExclusions.join(", ")}
Cooked-only (never raw): ${profile.cookedOnly.join(", ")}

Rewrite ONLY the flagged recipes so they have ZERO excluded ingredients and ZERO raw tomato/garlic usage while remaining strictly slow-cooker ${profile.defaultServings}-serving meals. Keep the non-flagged recipes intact. Return the complete JSON object {"meals": [...]} with all ${meals.length} meals in the same schema.`;

  const repaired = await callGeminiJson<GeminiMealPlanResponse>(
    settings,
    [
      {
        text: `${repairPrompt}\n\nOriginal meals JSON:\n${JSON.stringify({ meals })}`,
      },
    ],
    0.2
  );
  return hydrateMeals(repaired.meals || [], profile.defaultServings);
}

export async function generateWeeklyMealPlan(
  settings: LocalSettings,
  profile: KitchenProfile,
  pantry: PantryData,
  recentHistory: MealHistoryEntry[],
  nights: number,
  extraRequest?: string
): Promise<PlannedMeal[]> {
  const prompt = buildMealPrompt(profile, pantry, recentHistory, nights, extraRequest);
  const raw = await callGeminiJson<GeminiMealPlanResponse>(settings, [{ text: prompt }], 0.5);
  const meals = hydrateMeals(raw.meals || [], profile.defaultServings);
  return guardAndRepairMeals(settings, meals, profile);
}

export async function swapSingleMeal(
  settings: LocalSettings,
  profile: KitchenProfile,
  pantry: PantryData,
  currentPlan: MealPlanData,
  mealId: string,
  customNote?: string
): Promise<PlannedMeal> {
  const target = currentPlan.meals.find((m) => m.id === mealId);
  const otherMeals = currentPlan.meals
    .filter((m) => m.id !== mealId)
    .map((m) => `${m.dayLabel}: ${m.title} (${m.proteinCut})`);

  const basePrompt = buildMealPrompt(
    profile,
    pantry,
    currentPlan.recentHistory,
    1,
    `Replace ONLY ${target?.dayLabel || "this night"} (was "${target?.title || ""}").
Other nights already on this week's menu (do NOT repeat their protein cut or flavor profile): ${otherMeals.join("; ")}.
${customNote ? `User preference for replacement: ${customNote}` : ""}`
  );

  const raw = await callGeminiJson<GeminiMealPlanResponse>(settings, [{ text: basePrompt }], 0.6);
  const candidates = hydrateMeals(raw.meals || [], profile.defaultServings);
  const repaired = await guardAndRepairMeals(settings, candidates, profile);
  const replacement = repaired[0];
  if (!replacement) {
    throw new Error("Gemini did not return a replacement meal.");
  }
  return {
    ...replacement,
    id: target?.id || replacement.id,
    dayLabel: target?.dayLabel || replacement.dayLabel,
  };
}
