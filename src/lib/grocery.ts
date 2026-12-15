import {
  GROCERY_CATEGORIES,
  GroceryCategory,
  GroceryItem,
  GroceryListData,
  KitchenProfile,
  MealPlanData,
  PantryData,
} from "../types/models";
import { getNextFridayIso } from "./defaults";

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function buildGroceryListFromPlan(
  plan: MealPlanData,
  pantry: PantryData,
  existing: GroceryListData
): GroceryListData {
  const now = new Date().toISOString();
  const existingByName = new Map<string, GroceryItem>();
  for (const item of existing.items) {
    existingByName.set(normalizeName(item.name), item);
  }

  const activePantryIds = new Set(
    pantry.items
      .filter((p) => p.level !== "out" && p.quantity > 0)
      .map((p) => p.id)
  );
  const activePantryNames = new Set(
    pantry.items
      .filter((p) => p.level !== "out" && p.quantity > 0)
      .map((p) => normalizeName(p.name))
  );

  const aggregated = new Map<
    string,
    {
      name: string;
      quantities: string[];
      category: GroceryCategory;
      mealTitles: Set<string>;
      source: "meal-plan" | "low-stock";
      sparkyNote?: string;
    }
  >();

  for (const meal of plan.meals) {
    if (meal.status !== "planned") continue;
    for (const ing of meal.ingredients) {
      if (ing.haveOnHand) continue;
      if (ing.fromPantryItemId && activePantryIds.has(ing.fromPantryItemId)) continue;
      const key = normalizeName(ing.name);
      if (!key) continue;
      // Don't auto-skip if meal explicitly flagged haveOnHand=false unless exact pantry match exists & isn't flagged
      if (activePantryNames.has(key) && ing.fromPantryItemId) continue;

      const cur = aggregated.get(key);
      if (cur) {
        if (ing.amount && !cur.quantities.includes(ing.amount)) {
          cur.quantities.push(ing.amount);
        }
        cur.mealTitles.add(meal.title);
        if (!cur.sparkyNote && ing.sparkyNote) cur.sparkyNote = ing.sparkyNote;
      } else {
        aggregated.set(key, {
          name: ing.name,
          quantities: ing.amount ? [ing.amount] : ["1"],
          category: ing.category || "Other",
          mealTitles: new Set([meal.title]),
          source: "meal-plan",
          sparkyNote: ing.sparkyNote,
        });
      }
    }
  }

  for (const p of pantry.items) {
    if (!p.restockOnFriday && p.level !== "low" && p.level !== "out") continue;
    if (!p.restockOnFriday && p.isFreezerMeat) continue; // Don't auto-add freezer farm meats to Walmart list
    const key = normalizeName(p.name);
    if (!key || aggregated.has(key)) continue;
    aggregated.set(key, {
      name: p.name,
      quantities: [p.packageSize || `1 ${p.unit || "item"}`],
      category: p.category || "Other",
      mealTitles: new Set(["Restock pantry"]),
      source: "low-stock",
    });
  }

  const nextItems: GroceryItem[] = [];

  for (const [key, agg] of aggregated.entries()) {
    const prev = existingByName.get(key);
    nextItems.push({
      id: prev?.id || makeId("groc"),
      name: agg.name,
      quantity: agg.quantities.join(" + "),
      category: agg.category,
      checked: prev?.checked ?? false,
      source: agg.source,
      mealTitles: Array.from(agg.mealTitles),
      sparkyNote: agg.sparkyNote || prev?.sparkyNote,
      updatedAt: now,
    });
  }

  // Keep manual items the user added directly
  for (const prev of existing.items) {
    if (prev.source === "manual" && !aggregated.has(normalizeName(prev.name))) {
      nextItems.push(prev);
    }
  }

  return {
    pickupDate: existing.pickupDate || getNextFridayIso(),
    items: nextItems,
    updatedAt: now,
  };
}

export function groupItemsByCategory(
  items: GroceryItem[]
): Array<{ category: GroceryCategory; items: GroceryItem[] }> {
  const map = new Map<GroceryCategory, GroceryItem[]>();
  for (const cat of GROCERY_CATEGORIES) map.set(cat, []);
  for (const item of items) {
    const bucket = map.get(item.category) || map.get("Other")!;
    bucket.push(item);
  }
  return GROCERY_CATEGORIES.map((category) => ({
    category,
    items: map.get(category) || [],
  })).filter((g) => g.items.length > 0);
}

export function formatSparkyPrompt(
  items: GroceryItem[],
  profile: KitchenProfile
): string {
  const walmartItems = items.filter(
    (item) => !item.checked && (profile.storeRouting[item.category] ?? "walmart") === "walmart"
  );
  if (walmartItems.length === 0) {
    return "No unchecked Walmart items on the Friday list.";
  }
  const lines = walmartItems.map((item) => {
    const qty = item.quantity?.trim() ? `${item.quantity.trim()} ` : "";
    const note = item.sparkyNote?.trim() ? ` (${item.sparkyNote.trim()})` : "";
    return `- ${qty}${item.name}${note}`;
  });
  return [
    "Add these groceries for pickup to my cart (Great Value or store brand is fine):",
    ...lines,
  ].join("\n");
}

export function formatSeparateStoreList(
  items: GroceryItem[],
  profile: KitchenProfile
): string {
  const separateItems = items.filter(
    (item) => !item.checked && (profile.storeRouting[item.category] ?? "walmart") === "separate"
  );
  if (separateItems.length === 0) {
    return `No unchecked items routed to ${profile.separateStoreName || "Separate Store"}.`;
  }
  const grouped = groupItemsByCategory(separateItems);
  const lines: string[] = [`${profile.separateStoreName || "Separate Store"} Shopping List:`];
  for (const group of grouped) {
    lines.push(`\n${group.category}:`);
    for (const item of group.items) {
      const qty = item.quantity?.trim() ? `${item.quantity.trim()} ` : "";
      lines.push(`- ${qty}${item.name}`);
    }
  }
  return lines.join("\n");
}

export function walmartSearchUrl(item: Pick<GroceryItem, "name">): string {
  return `https://www.walmart.com/search?q=${encodeURIComponent(item.name)}`;
}
