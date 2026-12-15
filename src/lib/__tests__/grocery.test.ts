import { describe, expect, it } from "vitest";
import {
  createEmptyGroceryList,
  createEmptyMealPlan,
  createEmptyPantry,
  DEFAULT_KITCHEN_PROFILE,
} from "../defaults";
import {
  buildGroceryListFromPlan,
  formatSeparateStoreList,
  formatSparkyPrompt,
  walmartSearchUrl,
} from "../grocery";

describe("grocery list and Sparky formatting", () => {
  it("aggregates missing meal ingredients + low stock pantry items without duplicating on-hand items", () => {
    const pantry = createEmptyPantry();
    pantry.items = [
      {
        id: "p-roast",
        name: "Beef Chuck Roast",
        zone: "Freezer 1",
        category: "Meat",
        quantity: 2,
        unit: "pack",
        level: "full",
        isFreezerMeat: true,
        updatedAt: "2026-12-14T00:00:00Z",
      },
      {
        id: "p-vinegar",
        name: "Apple Cider Vinegar",
        zone: "Pantry",
        category: "Baking & Oils",
        quantity: 1,
        unit: "bottle",
        packageSize: "32 oz",
        level: "low",
        restockOnFriday: true,
        updatedAt: "2026-12-14T00:00:00Z",
      },
    ];

    const plan = createEmptyMealPlan();
    plan.meals = [
      {
        id: "m1",
        dayLabel: "Monday",
        title: "Pot Roast",
        proteinCut: "Chuck Roast",
        needsThaw: true,
        servings: 4,
        cookTimeLow: "8 hrs",
        prepMinutes: 10,
        summary: "Pot roast",
        ingredients: [
          {
            name: "Beef Chuck Roast",
            amount: "3 lb",
            category: "Meat",
            fromPantryItemId: "p-roast",
            haveOnHand: true,
          },
          {
            name: "Baby carrots",
            amount: "1 lb",
            category: "Produce",
            haveOnHand: false,
          },
        ],
        steps: ["Cook low"],
        status: "planned",
      },
      {
        id: "m2",
        dayLabel: "Tuesday",
        title: "Pork Stew",
        proteinCut: "Pork Shoulder",
        needsThaw: true,
        servings: 4,
        cookTimeLow: "8 hrs",
        prepMinutes: 10,
        summary: "Pork stew",
        ingredients: [
          {
            name: "Baby carrots",
            amount: "1 lb",
            category: "Produce",
            haveOnHand: false,
          },
          {
            name: "Crushed tomatoes",
            amount: "28 oz",
            category: "Canned & Jarred",
            haveOnHand: false,
          },
        ],
        steps: ["Cook low"],
        status: "planned",
      },
    ];

    const list = buildGroceryListFromPlan(plan, pantry, createEmptyGroceryList());
    const names = list.items.map((i) => i.name);
    expect(names).not.toContain("Beef Chuck Roast");
    expect(names).toContain("Baby carrots");
    expect(names).toContain("Crushed tomatoes");
    expect(names).toContain("Apple Cider Vinegar");
  });

  it("excludes Produce from Sparky prompt when Produce is routed to Aldi", () => {
    const profile = {
      ...DEFAULT_KITCHEN_PROFILE,
      storeRouting: {
        ...DEFAULT_KITCHEN_PROFILE.storeRouting,
        Produce: "separate" as const,
      },
    };
    const items = [
      {
        id: "1",
        name: "baby carrots",
        quantity: "1 lb",
        category: "Produce" as const,
        checked: false,
        source: "meal-plan" as const,
        updatedAt: "2026-12-14T00:00:00Z",
      },
      {
        id: "2",
        name: "crushed tomatoes",
        quantity: "28 oz",
        category: "Canned & Jarred" as const,
        checked: false,
        source: "meal-plan" as const,
        sparkyNote: "no onion or peppers",
        updatedAt: "2026-12-14T00:00:00Z",
      },
    ];

    const sparky = formatSparkyPrompt(items, profile);
    expect(sparky).toContain("crushed tomatoes (no onion or peppers)");
    expect(sparky).not.toContain("baby carrots");

    const aldi = formatSeparateStoreList(items, profile);
    expect(aldi).toContain("Aldi Shopping List:");
    expect(aldi).toContain("baby carrots");
    expect(walmartSearchUrl(items[1])).toBe("https://www.walmart.com/search?q=crushed%20tomatoes");
  });
});
