import { KitchenProfile } from "../types/models";

export interface ExclusionFamily {
  canonical: string;
  variants: string[];
  hiddenFormsNote?: string;
}

export const EXCLUSION_FAMILIES: Record<string, ExclusionFamily> = {
  onion: {
    canonical: "onion",
    variants: [
      "onion",
      "onions",
      "onion powder",
      "dehydrated onion",
      "dried minced onion",
      "onion salt",
      "onion flakes",
      "french onion",
      "pearl onion",
      "pearl onions",
      "red onion",
      "yellow onion",
      "white onion",
      "sweet onion",
    ],
    hiddenFormsNote:
      "Forbids all fresh, dried, powdered, salted, and soup-mix onion forms (e.g., onion powder, dehydrated onion, French onion mix, bullion/broths with onion).",
  },
  shallots: {
    canonical: "shallots",
    variants: ["shallot", "shallots"],
  },
  scallions: {
    canonical: "scallions",
    variants: [
      "scallion",
      "scallions",
      "green onion",
      "green onions",
      "spring onion",
      "spring onions",
    ],
  },
  chives: {
    canonical: "chives",
    variants: ["chive", "chives", "dried chives"],
  },
  "green bell pepper": {
    canonical: "green bell pepper",
    variants: [
      "green bell pepper",
      "green bell peppers",
      "green pepper",
      "green peppers",
    ],
  },
  rosemary: {
    canonical: "rosemary",
    variants: ["rosemary", "dried rosemary", "fresh rosemary", "herbes de provence"],
    hiddenFormsNote:
      "Also avoid herb blends commonly containing rosemary (such as Herbes de Provence or Italian herb mixes unless verified safe).",
  },
  cloves: {
    canonical: "cloves",
    variants: [
      "clove",
      "cloves",
      "ground cloves",
      "whole cloves",
      "mulling spice",
      "pumpkin pie spice",
      "chinese five-spice",
      "five-spice",
      "garam masala",
    ],
    hiddenFormsNote:
      "Refers to the spice cloves (whole or ground) and warm baking/spice blends that include cloves (e.g., five-spice, garam masala, pumpkin pie spice, mulling spice). Garlic cloves ARE permitted when cooked.",
  },
  allspice: {
    canonical: "allspice",
    variants: ["allspice", "ground allspice", "whole allspice"],
  },
  nutmeg: {
    canonical: "nutmeg",
    variants: ["nutmeg", "ground nutmeg", "whole nutmeg"],
  },
  "star anise": {
    canonical: "star anise",
    variants: ["star anise"],
  },
  cardamom: {
    canonical: "cardamom",
    variants: ["cardamom", "ground cardamom", "cardamom pods"],
  },
  lavender: {
    canonical: "lavender",
    variants: ["lavender", "culinary lavender"],
  },
};

const ALIAS_TO_CANONICAL: Record<string, string> = {
  onions: "onion",
  "onion powder": "onion",
  "dehydrated onion": "onion",
  shallot: "shallots",
  scallion: "scallions",
  "green onion": "scallions",
  "green onions": "scallions",
  chive: "chives",
  "green pepper": "green bell pepper",
  "green peppers": "green bell pepper",
  "green bell peppers": "green bell pepper",
  clove: "cloves",
};

export function resolveExclusionFamily(term: string): ExclusionFamily {
  const key = term.trim().toLowerCase();
  const canonicalKey = ALIAS_TO_CANONICAL[key] || key;
  if (EXCLUSION_FAMILIES[canonicalKey]) {
    return EXCLUSION_FAMILIES[canonicalKey];
  }
  return {
    canonical: term.trim(),
    variants: [term.trim()],
  };
}

export function getExpandedExclusionVariants(hardExclusions: string[]): string[] {
  const seen = new Set<string>();
  for (const term of hardExclusions) {
    const trimmed = term.trim();
    if (!trimmed) continue;
    const family = resolveExclusionFamily(trimmed);
    seen.add(trimmed);
    for (const v of family.variants) {
      seen.add(v);
    }
  }
  return Array.from(seen);
}

export function formatKitchenKnowledgeForLlm(
  profile: KitchenProfile,
  mode: "scan" | "plan"
): string {
  const exclusionLines = profile.hardExclusions
    .map((t) => t.trim())
    .filter(Boolean)
    .map((term) => {
      const fam = resolveExclusionFamily(term);
      const extras = fam.variants.filter((v) => v.toLowerCase() !== term.toLowerCase());
      const note = fam.hiddenFormsNote ? ` — ${fam.hiddenFormsNote}` : "";
      const variantsText = extras.length > 0 ? ` (includes: ${extras.join(", ")})` : "";
      return `  * ${term}${variantsText}${note}`;
    });

  const cookedLines = profile.cookedOnly
    .map((t) => t.trim())
    .filter(Boolean)
    .map(
      (item) =>
        `  * ${item}: Permitted ONLY when fully cooked before serving. Never use raw, uncooked, or as a fresh topping/garnish.`
    );

  const methodLine =
    profile.cookingStyle === "slow-cooker-only"
      ? "Strictly slow-cooker / Crock-Pot recipes only (no oven, grill, or skillet-only dinners)."
      : profile.cookingStyle === "prefer-slow-cooker"
        ? "Prefer Crock-Pot recipes, but allow other methods when better suited."
        : "Any cooking method is welcome. Choose a suitable method for each dish.";

  const lines = [
    "HOUSEHOLD KITCHEN KNOWLEDGE (AUTHORITATIVE RULES):",
    `- Cooking Method & Yield: ${methodLine} Default servings: ${profile.defaultServings}. Prefer freezer meats first: ${profile.preferFreezerMeat ? "YES" : "NO"}.`,
    `- Hard Exclusions (ZERO tolerance in ingredients, spice blends, rubs, broths, sauces, or steps):`,
    ...(exclusionLines.length > 0 ? exclusionLines : ["  * None specified."]),
    `- Cooked-Only Ingredients:`,
    ...(cookedLines.length > 0 ? cookedLines : ["  * None specified."]),
    `- Store Preferences: Default Friday pickup via Walmart (store/Great Value brands acceptable). Separate store name: ${profile.separateStoreName || "Separate Store"}.`,
    `- Household Operational Notes:\n${profile.householdNotes
      .split("\n")
      .map((l) => `  ${l.trim()}`)
      .filter((l) => l.trim().length > 0)
      .join("\n")}`,
  ];

  if (mode === "scan") {
    lines.push(
      "- Scanner Guidance: Flag any commercial spice blend, rub, marinade, sauce, soup base, or broth whose ingredients might hide any Hard Exclusion above."
    );
  }

  return lines.join("\n");
}
