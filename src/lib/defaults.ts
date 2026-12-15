import {
  GroceryCategory,
  GroceryListData,
  KitchenProfile,
  LocalSettings,
  MealPlanData,
  PantryData,
  StoreRoute,
} from "../types/models";

export const DEFAULT_GEMINI_MODELS = [
  { id: "gemini-flash-latest", label: "Gemini Flash Latest (Recommended)" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
  { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite (Fastest)" },
];

export const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  githubOwner: "mrwuss",
  githubRepo: "pantry-planner-data",
  githubToken: "",
  geminiApiKey: "",
  geminiModel: "gemini-flash-latest",
};

export const DEFAULT_STORE_ROUTING: Record<GroceryCategory, StoreRoute> = {
  Produce: "walmart",
  "Dairy & Refrigerated": "walmart",
  "Canned & Jarred": "walmart",
  "Dry Goods & Grains": "walmart",
  "Spices & Condiments": "walmart",
  "Baking & Oils": "walmart",
  Meat: "walmart",
  Frozen: "walmart",
  Other: "walmart",
};

export const DEFAULT_KITCHEN_PROFILE: KitchenProfile = {
  hardExclusions: [
    "onions",
    "onion powder",
    "dehydrated onion",
    "green peppers",
    "green bell peppers",
    "scallions",
    "green onions",
    "chives",
    "rosemary",
    "cloves",
    "potpourri-style spices",
  ],
  cookedOnly: ["garlic", "tomatoes"],
  cookingStyle: "slow-cooker-only",
  defaultServings: 4,
  defaultNightsPerWeek: 5,
  preferFreezerMeat: true,
  storageZones: [
    "Freezer 1",
    "Freezer 2",
    "Freezer 3",
    "Fridge",
    "Pantry",
    "Spice Cabinet",
  ],
  storeRouting: { ...DEFAULT_STORE_ROUTING },
  separateStoreName: "Aldi",
  householdNotes: [
    "Strictly slow-cooker dinners targeting 4 servings (dinner for two plus leftovers).",
    "Meat comes primarily from three deep freezers stocked with roughly a whole cow and 1.5 pigs across cuts: lots of ground beef, ground pork (NOT breakfast/Italian sausage), roasts, beef ribs, pork ribs, and briskets.",
    "Rotate protein cuts and flavor profiles across the week so meals never feel repetitive.",
    "Never include onions (fresh, dried, or onion powder), green peppers, scallions, chives, rosemary, cloves, or potpourri-style spices/blends.",
    "Garlic is OK only when cooked. Tomatoes are OK only when cooked (never raw tomatoes in chili or as fresh garnish).",
    "Friday pickup order goes through Walmart (Great Value or store brand is fine). Produce may be switched to Aldi / separate trip at any time.",
  ].join("\n"),
  updatedAt: "2026-12-14T00:00:00.000Z",
};

export function createEmptyPantry(): PantryData {
  return {
    items: [],
    verifiedBlends: {},
    updatedAt: new Date().toISOString(),
  };
}

export function getNextFridayIso(from = new Date()): string {
  const d = new Date(from);
  const day = d.getDay(); // 0 Sun .. 5 Fri .. 6 Sat
  const diff = (5 - day + 7) % 7;
  d.setDate(d.getDate() + diff);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const date = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

export function getMondayOfWeekIso(from = new Date()): string {
  const d = new Date(from);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const date = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

export function createEmptyMealPlan(): MealPlanData {
  return {
    weekOf: getMondayOfWeekIso(),
    meals: [],
    recentHistory: [],
    favorites: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptyGroceryList(): GroceryListData {
  return {
    pickupDate: getNextFridayIso(),
    items: [],
    updatedAt: new Date().toISOString(),
  };
}
