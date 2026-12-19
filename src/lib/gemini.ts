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
import { formatKitchenKnowledgeForLlm } from "./knowledge";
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

${formatKitchenKnowledgeForLlm(profile, "scan")}

Existing items already logged in "${zone}" (match matchedExistingId when the photo clearly shows the same item so we update rather than duplicate):
${JSON.stringify(existingInZone)}

Instructions:
1. Extract every clearly identifiable food, spice, condiment, or meat package across all attached photos (deduplicating across angles).
2. For deep freezer photos, identify the meat cut (e.g. "Ground Beef", "Ground Pork (not sausage)", "Beef Chuck Roast", "Pork Ribs", "Beef Brisket"), count visible packages as quantity, set unit="pack", estimate packageSize (e.g. "~1 lb", "~3 lb"), and set isFreezerMeat=true only for meat. Frozen vegetables and other non-meats must be false.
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
      isFreezerMeat: item.isFreezerMeat === true,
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
    cookingMethod: string;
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
    .filter((i) => i.level !== "out" && i.quantity > 0 && i.safetyStatus !== "banned" && i.safetyStatus !== "needs-check")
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

${formatKitchenKnowledgeForLlm(profile, "plan")}

PLANNING & PANTRY MATCHING RULES:
1. Every dinner must strictly follow the Household Kitchen Knowledge rules above (zero excluded ingredients or hidden derivatives, cooked-only items fully cooked before serving).
2. Freezer Thaw Tracking: Set needsThaw=true and provide a clear thawReminder (e.g., "Move from Freezer 1 to fridge the night before") whenever meat is pulled from a freezer zone.
3. Pantry Matching:
   - Check the pantry inventory below. When an ingredient is already on hand in enough quantity, set haveOnHand=true and include its exact fromPantryItemId.
   - When an ingredient must be bought for Friday pickup, set haveOnHand=false and give a clean, store-friendly name & quantity (e.g., name="baby gold potatoes", amount="1.5 lb", sparkyNote="Great Value fine").
${extraRequest ? `4. Specific Request for this week: ${extraRequest}\n` : ""}
Recent meals cooked (avoid repeating right away):
${recent.length ? recent.join("; ") : "None yet."}

Current Pantry & Deep Freezer Inventory:
${JSON.stringify(usablePantry)}

Return strict JSON:
{
  "meals": [
    {
      "dayLabel": "Monday",
      "title": "Name of dish",
      "cookingMethod": "Use exactly Slow cooker for Crock-Pot meals, otherwise name the actual method",
      "proteinCut": "Beef Chuck Roast",
      "freezerZone": "Freezer 1",
      "needsThaw": true,
      "thawReminder": "Move roast to fridge Sunday night",
      "servings": ${profile.defaultServings},
      "cookTimeLow": "Cooking duration, including Low setting only for slow cookers",
      "cookTimeHigh": "High duration for slow cookers only, otherwise empty string",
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

function isSlowCooker(method?: string) {
  return /^(slow[ -]?cooker|crock[ -]?pot)$/i.test(method?.trim() ?? "");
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
    cookingMethod: m.cookingMethod?.trim() || "Method unspecified",
    cookTimeLow: m.cookTimeLow || "Time unspecified",
    cookTimeHigh: isSlowCooker(m.cookingMethod) ? m.cookTimeHigh || undefined : undefined,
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
  function checkMeal(meal: PlannedMeal) {
    const { violations } = validateMealAgainstProfile(meal, profile);
    if (profile.cookingStyle === "slow-cooker-only" && !isSlowCooker(meal.cookingMethod)) {
      violations.push("Use the Slow cooker method only and label it Slow cooker.");
    }
    return { ok: violations.length === 0, violations };
  }
  const flagged = meals
    .map((meal) => ({ meal, check: checkMeal(meal) }))
    .filter((entry) => !entry.check.ok);

  if (flagged.length === 0) return meals;

  const repairPrompt = `Some generated recipes violated the household's safety rules:
${flagged
  .map((f) => `- "${f.meal.title}": ${f.check.violations.join("; ")}`)
  .join("\n")}

${formatKitchenKnowledgeForLlm(profile, "plan")}

Rewrite ONLY the flagged recipes so they have ZERO excluded ingredients (including hidden forms) and ZERO raw uses of cooked-only ingredients while following the cooking preference and serving ${profile.defaultServings}. Keep the non-flagged recipes intact. Return the complete JSON object {"meals": [...]} with all ${meals.length} meals in the same schema.`;

  const repaired = await callGeminiJson<GeminiMealPlanResponse>(
    settings,
    [
      {
        text: `${repairPrompt}\n\nOriginal meals JSON:\n${JSON.stringify({ meals })}`,
      },
    ],
    0.2
  );
  const result = hydrateMeals(repaired.meals || [], profile.defaultServings);
  if (result.length !== meals.length || result.some((meal) => !checkMeal(meal).ok)) {
    throw new Error("Recipes still conflict with your kitchen rules or cooking method. Please try again.");
  }
  return result;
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
  if (meals.length !== nights) throw new Error("Incomplete meal plan. Please try again.");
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
