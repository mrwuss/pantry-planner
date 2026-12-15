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
    "onion",
    "shallots",
    "scallions",
    "chives",
    "green bell pepper",
    "rosemary",
    "cloves",
    "allspice",
    "nutmeg",
    "star anise",
    "cardamom",
    "lavender",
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
    "Deep Freezer Inventory: Primary proteins come from three deep freezers stocked with beef and pork cuts (ground beef, plain unseasoned ground pork — NOT breakfast or Italian sausage, beef roasts, pork roasts, beef ribs, pork ribs, and briskets).",
    "Weekly Variety: Rotate protein cuts and flavor profiles across the week so dinners do not repeat cuts or sauces back-to-back.",
    "Flavor Profile: Favor savory, smoky, herb-free-of-rosemary, garlic-forward, BBQ, Tex-Mex (no green peppers/onions), and savory slow-braised profiles. Avoid floral or sweet warm-baking spice profiles.",
    "Hidden Ingredients: When choosing broths, seasoning packets, or sauces, pick plain or verified-safe options without onion powder, rosemary, or cloves.",
    "Grocery Fulfillment: Walmart Friday pickup is default (Great Value / store brands fine); produce may be routed to Aldi.",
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
