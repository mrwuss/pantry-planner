import { GroceryCategory, KitchenProfile, PlannedMeal } from "../types/models";

const EXTRA_EXCLUSION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bonion(s)?\b/i, label: "onions / onion powder" },
  { pattern: /\bshallot(s)?\b/i, label: "shallots (onion family)" },
  { pattern: /\bgreen\s+(bell\s+)?pepper(s)?\b/i, label: "green peppers" },
  { pattern: /\bscallion(s)?\b/i, label: "scallions" },
  { pattern: /\bchive(s)?\b/i, label: "chives" },
  { pattern: /\brosemary\b/i, label: "rosemary" },
  { pattern: /\bclove(s)?\b(?!\s*(?:of\s+)?garlic)/i, label: "cloves" },
  { pattern: /\b(allspice|nutmeg|cardamom|star anise|potpourri)\b/i, label: "potpourri-style spice" },
  { pattern: /\bfrench\s+onion\b/i, label: "onion mix" },
];

const RAW_COOKED_ONLY_HINTS = [
  /\braw\b/i,
  /\bfresh\s+diced\s+tomato/i,
  /\buncooked\b/i,
  /\bslice[sd]?\s+fresh\s+tomato/i,
  /\bgarnish\s+with\s+(fresh\s+)?(tomato|garlic)/i,
  /\btop\s+with\s+(fresh\s+|diced\s+|raw\s+)?tomato/i,
  /\braw\s+garlic\b/i,
  /\bminced\s+garlic\s+(?:on\s+top|as\s+garnish|after\s+cooking)/i,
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
  const combinedRaw = chunks.join("\n");
  const combinedCleaned = normalizeTextForExclusion(combinedRaw);

  for (const term of profile.hardExclusions) {
    const trimmed = term.trim();
    if (!trimmed || trimmed.toLowerCase().includes("potpourri")) continue;
    const rx = new RegExp(`\\b${escapeRegex(trimmed)}\\b`, "i");
    if (rx.test(combinedCleaned)) {
      violations.add(`Contains banned ingredient "${trimmed}"`);
    }
  }

  for (const { pattern, label } of EXTRA_EXCLUSION_PATTERNS) {
    if (pattern.test(combinedCleaned)) {
      violations.add(`Matches excluded "${label}"`);
    }
  }

  // Check cooked-only rules (garlic, tomatoes must not be used raw / uncooked)
  const cookedLower = profile.cookedOnly.map((c) => c.toLowerCase().trim());
  if (cookedLower.some((c) => c.includes("tomato") || c.includes("garlic"))) {
    for (const line of chunks) {
      const hasTarget = /\b(tomato|tomatoes|garlic)\b/i.test(line);
      if (!hasTarget) continue;
      for (const rawHint of RAW_COOKED_ONLY_HINTS) {
        if (rawHint.test(line)) {
          violations.add(`Possible raw use of cooked-only item in: "${line.slice(0, 80)}"`);
        }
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
