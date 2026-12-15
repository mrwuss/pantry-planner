import { describe, expect, it } from "vitest";
import { DEFAULT_KITCHEN_PROFILE } from "../defaults";
import { isPotentialBlend, validateMealAgainstProfile } from "../safety";
import { PlannedMeal } from "../../types/models";

function makeMeal(overrides: Partial<PlannedMeal> = {}): PlannedMeal {
  return {
    id: "m1",
    dayLabel: "Monday",
    title: "Slow Cooker Honey Garlic Chuck Roast",
    proteinCut: "Beef Chuck Roast",
    freezerZone: "Freezer 1",
    needsThaw: true,
    servings: 4,
    cookTimeLow: "8 hrs on Low",
    prepMinutes: 15,
    summary: "Tender beef chuck roast cooked low and slow with honey and soy.",
    ingredients: [
      { name: "beef chuck roast", amount: "3 lb", category: "Meat", haveOnHand: true },
      { name: "4 cloves of garlic, minced", amount: "4 cloves", category: "Produce", haveOnHand: true },
      { name: "crushed tomatoes", amount: "14 oz", category: "Canned & Jarred", haveOnHand: false },
    ],
    steps: [
      "Place roast in slow cooker.",
      "Whisk soy sauce, honey, cooked minced garlic, and crushed tomatoes, then pour over roast.",
      "Cook on Low for 8 hours.",
    ],
    status: "planned",
    ...overrides,
  };
}

describe("validateMealAgainstProfile", () => {
  it("accepts slow-cooker meal with cooked garlic (cloves of garlic) and cooked tomatoes", () => {
    const res = validateMealAgainstProfile(makeMeal(), DEFAULT_KITCHEN_PROFILE);
    expect(res.ok).toBe(true);
    expect(res.violations).toEqual([]);
  });

  it("rejects onions, onion powder, green peppers, scallions, chives, rosemary, and spice cloves", () => {
    const bad = makeMeal({
      ingredients: [
        { name: "yellow onion, diced", amount: "1", category: "Produce", haveOnHand: false },
        { name: "green bell pepper", amount: "1", category: "Produce", haveOnHand: false },
        { name: "fresh rosemary", amount: "1 tbsp", category: "Produce", haveOnHand: false },
        { name: "ground cloves", amount: "1/4 tsp", category: "Spices & Condiments", haveOnHand: false },
        { name: "sliced scallions", amount: "2 tbsp", category: "Produce", haveOnHand: false },
        { name: "dried chives", amount: "1 tsp", category: "Spices & Condiments", haveOnHand: false },
      ],
    });
    const res = validateMealAgainstProfile(bad, DEFAULT_KITCHEN_PROFILE);
    expect(res.ok).toBe(false);
    expect(res.violations.length).toBeGreaterThanOrEqual(5);
  });

  it("rejects raw tomatoes or raw garlic garnish", () => {
    const rawTomatoMeal = makeMeal({
      steps: ["Cook beef on Low for 8 hours.", "Top with fresh diced tomatoes before serving."],
    });
    const res = validateMealAgainstProfile(rawTomatoMeal, DEFAULT_KITCHEN_PROFILE);
    expect(res.ok).toBe(false);
    expect(res.violations[0]).toMatch(/raw/i);
  });
});

describe("isPotentialBlend", () => {
  it("flags seasoning blends and broths for one-time label check", () => {
    expect(isPotentialBlend("Goya Adobo All-Purpose Seasoning", "Spices & Condiments")).toBe(true);
    expect(isPotentialBlend("Pompeian Olive Oil", "Baking & Oils")).toBe(false);
  });
});
