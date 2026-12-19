import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RefreshCw,
  Snowflake,
  Sparkles,
  Star,
  Utensils,
} from "lucide-react";
import { KitchenProfile, MealPlanData, PlannedMeal } from "../types/models";

interface MealPlanTabProps {
  profile: KitchenProfile;
  mealPlan: MealPlanData;
  isConfigured: boolean;
  busy: boolean;
  onGenerateWeek: (nights: number, extraRequest: string, style: KitchenProfile["cookingStyle"]) => Promise<void>;
  onSwapMeal: (mealId: string, note: string) => Promise<void>;
  onToggleThawed: (mealId: string) => void;
  onMarkCooked: (mealId: string) => void;
  onToggleFavorite: (meal: PlannedMeal) => void;
  onAddFavoriteToWeek: (meal: PlannedMeal) => void;
}

export function MealPlanTab({
  profile,
  mealPlan,
  isConfigured,
  busy,
  onGenerateWeek,
  onSwapMeal,
  onToggleThawed,
  onMarkCooked,
  onToggleFavorite,
  onAddFavoriteToWeek,
}: MealPlanTabProps) {
  const [nights, setNights] = useState(profile.defaultNightsPerWeek || 5);
  const [choice, setChoice] = useState<KitchenProfile["cookingStyle"]>();
  const style = choice ?? mealPlan.cookingStyle ?? "any";
  const [extraRequest, setExtraRequest] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [swapTargetId, setSwapTargetId] = useState<string | null>(null);
  const [swapNote, setSwapNote] = useState("");
  const [viewMode, setViewMode] = useState<"week" | "favorites">("week");

  const thawList = mealPlan.meals.filter((m) => m.status === "planned" && m.needsThaw);

  return (
    <div className="space-y-4">
      <div className="flex gap-2 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-black/5">
        <button
          type="button"
          onClick={() => setViewMode("week")}
          className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${
            viewMode === "week" ? "bg-[#1b4332] text-white" : "text-stone-600"
          }`}
        >
          This Week ({mealPlan.meals.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode("favorites")}
          className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${
            viewMode === "favorites" ? "bg-[#1b4332] text-white" : "text-stone-600"
          }`}
        >
          Favorites & History ({mealPlan.favorites.length})
        </button>
      </div>

      {viewMode === "week" ? (
        <>
          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-stone-900">Plan dinners</h2>
                <p className="text-xs text-stone-500">
                  {profile.defaultServings} servings · {profile.hardExclusions.length} exclusions · {profile.cookedOnly.length} cooked-only
                </p>
              </div>
              <select
                aria-label="Nights to plan"
                value={nights}
                onChange={(e) => setNights(Number(e.target.value))}
                className="rounded-xl border border-stone-300 bg-stone-50 px-2.5 py-2 text-sm font-semibold"
              >
                {[3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} nights
                  </option>
                ))}
              </select>
            </div>

            <label className="mt-3 block text-sm font-semibold text-stone-700">
              Cooking preference for the new plan
              <select value={style} disabled={busy}
                onChange={(e) => setChoice(e.target.value as KitchenProfile["cookingStyle"])}
                className="mt-1 block w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-3">
                <option value="any">Any method</option>
                <option value="prefer-slow-cooker">Prefer Crock-Pot</option>
                <option value="slow-cooker-only">Crock-Pot only</option>
              </select>
            </label>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={extraRequest}
                onChange={(e) => setExtraRequest(e.target.value)}
                placeholder="Optional note (e.g. use brisket, cozy soup)"
                className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
              <button
                type="button"
                disabled={busy || !isConfigured}
                onClick={() => onGenerateWeek(nights, extraRequest, style)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b4332] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {busy ? "Planning..." : "Generate"}
              </button>
            </div>
          </section>

          {thawList.length > 0 && (
            <section className="rounded-2xl border border-sky-200 bg-sky-50/80 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-900">
                <Snowflake className="h-4 w-4" />
                Freezer Thaw Reminders
              </div>
              <div className="space-y-2">
                {thawList.map((meal) => (
                  <label
                    key={meal.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-white/90 p-2.5 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(meal.thawed)}
                      onChange={() => onToggleThawed(meal.id)}
                      className="mt-0.5 h-5 w-5 rounded accent-[#1b4332]"
                    />
                    <div className="min-w-0 flex-1">
                      <span className={meal.thawed ? "line-through text-stone-400" : "font-medium text-stone-900"}>
                        {meal.dayLabel}: {meal.proteinCut}
                        {meal.freezerZone ? ` (${meal.freezerZone})` : ""}
                      </span>
                      {meal.thawReminder && (
                        <p className="text-xs text-sky-800">{meal.thawReminder}</p>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            </section>
          )}

          {mealPlan.meals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-600">
              <Utensils className="mx-auto mb-2 h-7 w-7 text-stone-400" />
              <p className="font-semibold text-stone-800">No dinners planned for this week yet</p>
              <p className="mt-1">
                Scan your freezers and pantry first, or tap <strong>Generate</strong> above to build your meal plan.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {mealPlan.meals.map((meal) => {
                const isExpanded = expandedId === meal.id;
                const isFav = mealPlan.favorites.some((f) => f.title === meal.title);
                const buyCount = meal.ingredients.filter((i) => !i.haveOnHand).length;

                return (
                  <article
                    key={meal.id}
                    className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 ${
                      meal.status === "cooked" ? "opacity-65" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : meal.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900">
                            {meal.dayLabel}
                          </span>
                          {meal.freezerZone && (
                            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-sky-900">
                              {meal.freezerZone}
                            </span>
                          )}
                          {meal.status === "cooked" && (
                            <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-stone-700">
                              Cooked
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-stone-900">{meal.title}</h3>
                        <p className="mt-0.5 text-xs text-stone-600">{meal.summary}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-stone-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {meal.cookingMethod || "Slow cooker"} · {meal.cookTimeLow}
                          </span>
                          <span>{meal.servings} servings</span>
                          <span>{buyCount === 0 ? "All on hand" : `${buyCount} to buy`}</span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Favorite recipe"
                          onClick={() => onToggleFavorite(meal)}
                          className="rounded-xl p-2 text-stone-400 hover:bg-stone-100"
                        >
                          <Star
                            className={`h-5 w-5 ${isFav ? "fill-amber-400 text-amber-500" : ""}`}
                          />
                        </button>
                        <button
                          type="button"
                          aria-label="Toggle recipe details"
                          onClick={() => setExpandedId(isExpanded ? null : meal.id)}
                          className="rounded-xl p-2 text-stone-500 hover:bg-stone-100"
                        >
                          {isExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 border-t border-stone-100 pt-3 text-sm">
                        <p className="mb-2 text-xs text-stone-500">
                          {meal.cookTimeLow}{meal.cookTimeHigh && " · " + meal.cookTimeHigh} · {meal.prepMinutes} min prep
                        </p>
                        <h4 className="font-semibold text-stone-800">Ingredients</h4>
                        <ul className="mt-1.5 space-y-1">
                          {meal.ingredients.map((ing, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-2 text-xs">
                              <span>
                                <strong>{ing.amount}</strong> {ing.name}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 font-semibold ${
                                  ing.haveOnHand
                                    ? "bg-emerald-50 text-emerald-800"
                                    : "bg-amber-50 text-amber-800"
                                }`}
                              >
                                {ing.haveOnHand ? "On hand" : "Friday list"}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <h4 className="mt-3 font-semibold text-stone-800">Steps</h4>
                        <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-stone-700">
                          {meal.steps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ol>

                        <div className="mt-4 flex flex-wrap gap-2">
                          {meal.status !== "cooked" && (
                            <button
                              type="button"
                              onClick={() => onMarkCooked(meal.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b4332] px-3.5 py-2 text-xs font-semibold text-white"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Mark Cooked (Update Pantry)
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy || !isConfigured}
                            onClick={() => {
                              setSwapTargetId(swapTargetId === meal.id ? null : meal.id);
                              setSwapNote("");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 disabled:opacity-50"
                          >
                            <RefreshCw className="h-4 w-4" />
                            Swap Meal
                          </button>
                        </div>

                        {swapTargetId === meal.id && (
                          <div className="mt-3 flex gap-2">
                            <input
                              type="text"
                              value={swapNote}
                              onChange={(e) => setSwapNote(e.target.value)}
                              placeholder="Optional (e.g. use ground pork instead)"
                              className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                await onSwapMeal(meal.id, swapNote);
                                setSwapTargetId(null);
                              }}
                              className="rounded-xl bg-stone-900 px-3 py-2 text-xs font-semibold text-white"
                            >
                              Replace
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
            <h2 className="text-base font-bold text-stone-900">Saved Favorites</h2>
            {mealPlan.favorites.length === 0 ? (
              <p className="mt-2 text-sm text-stone-500">
                Star any meal on your weekly plan to save it here for quick reuse.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {mealPlan.favorites.map((fav) => (
                  <div
                    key={fav.title}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900">{fav.title}</p>
                      <p className="text-xs text-stone-500">
                        {fav.cookingMethod || "Slow cooker"} · {fav.proteinCut} · {fav.cookTimeLow}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddFavoriteToWeek(fav)}
                      className="shrink-0 rounded-xl bg-[#1b4332] px-3 py-2 text-xs font-semibold text-white"
                    >
                      + This Week
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
            <h2 className="text-base font-bold text-stone-900">Recently Cooked</h2>
            {mealPlan.recentHistory.length === 0 ? (
              <p className="mt-2 text-sm text-stone-500">
                Meals marked cooked appear here so Gemini rotates cuts and avoids repeats.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-stone-100 text-sm">
                {mealPlan.recentHistory.slice(0, 15).map((entry, idx) => (
                  <li key={idx} className="flex items-center justify-between py-2">
                    <span className="font-medium text-stone-800">{entry.title}</span>
                    <span className="text-xs text-stone-500">
                      {new Date(entry.cookedAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
