import { GroceryCategory, KitchenProfile, PlannedMeal } from "../types/models";
import { getExpandedExclusionVariants } from "./knowledge";

const RAW_USE_VERBS = [
  "raw",
  "uncooked",
  "fresh\\s+diced",
  "fresh\\s+sliced",
  "fresh\\s+chopped",
  "fresh\\s+minced",
  "garnish\\s+with",
  "top\\s+with",
  "serve\\s+with\\s+fresh",
  "sprinkle\\s+raw",
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeTextForExclusion(text: string): string {
  // Strip garlic clove counts ("4 cloves", "4 cloves of garlic") per line unless it explicitly names spice cloves.
  return text
    .split("\n")
    .map((line) => {
      let cleaned = line
        .replace(/\b\d*\s*cloves?\s+(?:of\s+)?garlic\b/gi, "garlic")
        .replace(/\bgarlic\s+cloves?\b/gi, "garlic");
      if (/\bgarlic\b/i.test(cleaned) && !/\b(ground|whole)\s+cloves?\b/i.test(cleaned)) {
        cleaned = cleaned.replace(/\b\d*\s*cloves?\b/gi, "");
      }
      return cleaned;
    })
    .join("\n");
}

function buildCookedOnlyRegexes(term: string): RegExp[] {
  const base = term.trim().toLowerCase();
  if (!base) return [];
  const variants = new Set([base]);
  if (base.endsWith("es")) variants.add(base.slice(0, -2));
  if (base.endsWith("s")) variants.add(base.slice(0, -1));
  const itemPattern = Array.from(variants).map(escapeRegex).join("|");
  const verbPattern = RAW_USE_VERBS.join("|");
  return [
    new RegExp(`\\b(${verbPattern})\\s+(?:[\\w-]+\\s+){0,2}(?:${itemPattern})\\b`, "i"),
    new RegExp(`\\b(?:${itemPattern})\\b[^.\\n]{0,35}\\b(raw|uncooked|as\\s+garnish|after\\s+cooking|on\\s+top)\\b`, "i"),
  ];
}

export function validateMealAgainstProfile(
  meal: PlannedMeal,
  profile: KitchenProfile
): { ok: boolean; violations: string[] } {
  const violations = new Set<string>();

  const chunks = [
    meal.title,
    meal.summary,
    ...meal.ingredients.map((i) => `${i.amount} ${i.name} ${i.sparkyNote || ""}`),
    ...meal.steps,
  ];
  const combinedCleaned = normalizeTextForExclusion(chunks.join("\n"));

  const variants = getExpandedExclusionVariants(profile.hardExclusions);
  for (const variant of variants) {
    const trimmed = variant.trim();
    if (!trimmed) continue;
    const rx = new RegExp(`\\b${escapeRegex(trimmed)}\\b`, "i");
    if (rx.test(combinedCleaned)) {
      violations.add(`Contains excluded ingredient "${trimmed}"`);
    }
  }

  for (const cookedItem of profile.cookedOnly) {
    const patterns = buildCookedOnlyRegexes(cookedItem);
    if (patterns.length === 0) continue;
    for (const line of chunks) {
      if (patterns.some((rx) => rx.test(line))) {
        violations.add(`Possible raw use of cooked-only "${cookedItem}" in: "${line.slice(0, 80)}"`);
      }
    }
  }

  return {
    ok: violations.size === 0,
    violations: Array.from(violations),
  };
}

export function normalizeBlendKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function isPotentialBlend(name: string, category: GroceryCategory): boolean {
  if (category === "Spices & Condiments" || category === "Canned & Jarred") {
    return /\b(seasoning|blend|rub|mix|packet|broth|stock|soup|sauce|salsa|marinade|gravy|taco|chili|fajita|adobo|creole|cajun|italian|ranch|bouillon)\b/i.test(
      name
    );
  }
  return /\b(seasoning|rub|marinade|sauce|mix|packet|bouillon)\b/i.test(name);
}
