export type GroceryCategory =
  | "Produce"
  | "Dairy & Refrigerated"
  | "Canned & Jarred"
  | "Dry Goods & Grains"
  | "Spices & Condiments"
  | "Baking & Oils"
  | "Meat"
  | "Frozen"
  | "Other";

export const GROCERY_CATEGORIES: GroceryCategory[] = [
  "Produce",
  "Dairy & Refrigerated",
  "Canned & Jarred",
  "Dry Goods & Grains",
  "Spices & Condiments",
  "Baking & Oils",
  "Meat",
  "Frozen",
  "Other",
];

export type StoreRoute = "walmart" | "separate";

export type StockLevel = "full" | "medium" | "low" | "out";

export type SafetyStatus = "safe" | "banned" | "needs-check";

export interface KitchenProfile {
  hardExclusions: string[];
  cookedOnly: string[];
  cookingStyle: "any" | "prefer-slow-cooker" | "slow-cooker-only";
  defaultServings: number;
  defaultNightsPerWeek: number;
  preferFreezerMeat: boolean;
  storageZones: string[];
  storeRouting: Record<GroceryCategory, StoreRoute>;
  separateStoreName: string;
  householdNotes: string;
  updatedAt: string;
}

export interface PantryItem {
  id: string;
  name: string;
  zone: string;
  category: GroceryCategory;
  quantity: number;
  unit: string;
  packageSize?: string;
  level: StockLevel;
  isFreezerMeat?: boolean;
  safetyStatus?: SafetyStatus;
  safetyNote?: string;
  restockOnFriday?: boolean;
  notes?: string;
  updatedAt: string;
}

export interface VerifiedBlendEntry {
  status: "safe" | "banned";
  note?: string;
  checkedAt: string;
}

export interface PantryData {
  items: PantryItem[];
  deletedAt?: Record<string, string>;
  verifiedBlends: Record<string, VerifiedBlendEntry>;
  updatedAt: string;
}

export interface RecipeIngredient {
  name: string;
  amount: string;
  category: GroceryCategory;
  fromPantryItemId?: string;
  haveOnHand: boolean;
  sparkyNote?: string;
}

export interface PlannedMeal {
  id: string;
  dayLabel: string;
  title: string;
  proteinCut: string;
  freezerZone?: string;
  needsThaw: boolean;
  thawed?: boolean;
  thawReminder?: string;
  servings: number;
  cookingMethod?: string;
  cookTimeLow: string;
  cookTimeHigh?: string;
  prepMinutes: number;
  summary: string;
  ingredients: RecipeIngredient[];
  steps: string[];
  status: "planned" | "cooked" | "skipped";
  cookedAt?: string;
  isFavorite?: boolean;
}

export interface MealHistoryEntry {
  title: string;
  proteinCut: string;
  cookedAt: string;
}

export interface MealPlanData {
  cookingStyle?: KitchenProfile["cookingStyle"];
  weekOf: string;
  meals: PlannedMeal[];
  recentHistory: MealHistoryEntry[];
  favorites: PlannedMeal[];
  updatedAt: string;
}

export interface GroceryItem {
  id: string;
  name: string;
  quantity: string;
  category: GroceryCategory;
  checked: boolean;
  source: "meal-plan" | "low-stock" | "manual";
  mealTitles?: string[];
  sparkyNote?: string;
  updatedAt: string;
}

export interface GroceryListData {
  pickupDate: string;
  items: GroceryItem[];
  updatedAt: string;
}

export interface LocalSettings {
  githubOwner: string;
  githubRepo: string;
  githubToken: string;
  geminiApiKey: string;
  geminiModel: string;
}

export interface ScanIdentifiedDraft {
  tempId: string;
  include: boolean;
  name: string;
  category: GroceryCategory;
  quantity: number;
  unit: string;
  packageSize: string;
  level: StockLevel;
  isFreezerMeat: boolean;
  confidence: "high" | "medium" | "low";
  safetyStatus: SafetyStatus;
  verifiedByUser?: boolean;
  safetyReason: string;
  matchedExistingId?: string;
  notes?: string;
}

export interface ScanObscuredDraft {
  tempId: string;
  include: boolean;
  guess: string;
  locationHint: string;
  category: GroceryCategory;
  quantity: number;
  unit: string;
  level: StockLevel;
}

export interface ScanResultDraft {
  zone: string;
  identified: ScanIdentifiedDraft[];
  obscured: ScanObscuredDraft[];
  ignoredNonFood: string[];
}

export type SyncState = "setup" | "synced" | "syncing" | "offline" | "error";
