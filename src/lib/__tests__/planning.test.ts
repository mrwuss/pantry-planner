import { afterEach, expect, it, vi } from "vitest";
import { createEmptyPantry, createEmptyMealPlan, DEFAULT_KITCHEN_PROFILE, DEFAULT_LOCAL_SETTINGS } from "../defaults";
import { generateWeeklyMealPlan, swapSingleMeal } from "../gemini";
import { mergePantry } from "../githubSync";

const settings = { ...DEFAULT_LOCAL_SETTINGS, geminiApiKey: "test" };
const profile = DEFAULT_KITCHEN_PROFILE;
const pantry = createEmptyPantry();

function mockRecipes(...methods: string[]) {
  const meals = methods.map(cookingMethod => ({
    cookingMethod, title: "Beef and rice", cookTimeLow: "45 min", cookTimeHigh: "High",
    ingredients: [], steps: ["Cook rice."]
  }));
  const request = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ meals }) }] } }] }));
  vi.stubGlobal("fetch", request);
  return request;
}
afterEach(() => vi.unstubAllGlobals());

it("supports mixed plans without high settings on oven meals", async () => {
  const request = mockRecipes("Oven", "Slow cooker");
  const meals = await generateWeeklyMealPlan(settings, profile, pantry, [], 2);
  expect(request.mock.calls[0][1].body).toContain("Any cooking method");
  expect(meals.map(m => m.cookTimeHigh)).toEqual([undefined, "High"]);
});

it("allows a skillet when Crock-Pot is preferred", async () => {
  const request = mockRecipes("Skillet");
  await generateWeeklyMealPlan(settings, { ...profile, cookingStyle: "prefer-slow-cooker" }, pantry, [], 1);
  expect(request.mock.calls[0][1].body).toContain("Prefer Crock-Pot");
});

it("rejects a noncompliant swap after one repair attempt", async () => {
  const request = mockRecipes("Oven");
  await expect(swapSingleMeal(settings, { ...profile, cookingStyle: "slow-cooker-only" },
    pantry, createEmptyMealPlan(), "meal")).rejects.toThrow("cooking method");
  expect(request).toHaveBeenCalledTimes(2);
});

it("preserves deletion and another phone's quantity edit in either merge order", () => {
  const rice = { id: "r", name: "Rice", category: "Other" as const, zone: "Pantry",
    quantity: 1, unit: "bag", level: "full" as const, updatedAt: "2026-12-01" };
  const a = { ...pantry, items: [rice], deletedAt: { b: "2026-12-02" } };
  const b = { ...pantry, items: [{ ...rice, id: "b", name: "Beans" },
    { ...rice, quantity: 2, updatedAt: "2026-12-03" }] };
  for (const merged of [mergePantry(a,b), mergePantry(b,a)]) {
    expect(merged.items).toEqual([b.items[1]]);
  }
});
