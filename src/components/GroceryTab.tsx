import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Plus,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  GROCERY_CATEGORIES,
  GroceryCategory,
  GroceryItem,
  GroceryListData,
  KitchenProfile,
  StoreRoute,
} from "../types/models";
import {
  formatSeparateStoreList,
  formatSparkyPrompt,
  groupItemsByCategory,
  walmartSearchUrl,
} from "../lib/grocery";

interface GroceryTabProps {
  profile: KitchenProfile;
  groceryList: GroceryListData;
  onUpdateGroceryList: (next: GroceryListData) => void;
  onRebuildFromPlan: () => void;
  onToggleCategoryRoute: (category: GroceryCategory, route: StoreRoute) => void;
  onFinishPickup: () => void;
}

export function GroceryTab({
  profile,
  groceryList,
  onUpdateGroceryList,
  onRebuildFromPlan,
  onToggleCategoryRoute,
  onFinishPickup,
}: GroceryTabProps) {
  const [newName, setNewName] = useState("");
  const [newQty, setNewQty] = useState("1");
  const [newCategory, setNewCategory] = useState<GroceryCategory>("Produce");
  const [showRouting, setShowRouting] = useState(false);
  const [copiedBanner, setCopiedBanner] = useState<string>("");

  const grouped = useMemo(() => groupItemsByCategory(groceryList.items), [groceryList.items]);

  const walmartCount = useMemo(
    () =>
      groceryList.items.filter(
        (i) => !i.checked && (profile.storeRouting[i.category] ?? "walmart") === "walmart"
      ).length,
    [groceryList.items, profile.storeRouting]
  );

  const separateCount = useMemo(
    () =>
      groceryList.items.filter(
        (i) => !i.checked && (profile.storeRouting[i.category] ?? "walmart") === "separate"
      ).length,
    [groceryList.items, profile.storeRouting]
  );

  const checkedCount = groceryList.items.filter((i) => i.checked).length;

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBanner(label);
      setTimeout(() => setCopiedBanner(""), 3000);
    } catch {
      setCopiedBanner("Copy blocked — use long-press below");
    }
  }

  function updateItem(id: string, patch: Partial<GroceryItem>) {
    const now = new Date().toISOString();
    onUpdateGroceryList({
      ...groceryList,
      items: groceryList.items.map((it) => (it.id === id ? { ...it, ...patch, updatedAt: now } : it)),
      updatedAt: now,
    });
  }

  function deleteItem(id: string) {
    const now = new Date().toISOString();
    onUpdateGroceryList({
      ...groceryList,
      items: groceryList.items.filter((it) => it.id !== id),
      updatedAt: now,
    });
  }

  function addManualItem() {
    if (!newName.trim()) return;
    const now = new Date().toISOString();
    const item: GroceryItem = {
      id: `groc-${Date.now()}`,
      name: newName.trim(),
      quantity: newQty.trim() || "1",
      category: newCategory,
      checked: false,
      source: "manual",
      updatedAt: now,
    };
    onUpdateGroceryList({
      ...groceryList,
      items: [item, ...groceryList.items],
      updatedAt: now,
    });
    setNewName("");
    setNewQty("1");
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-stone-900">Friday Pickup List</h2>
            <div className="mt-1 flex items-center gap-2 text-xs text-stone-500">
              <span>Pickup date:</span>
              <input
                type="date"
                value={groceryList.pickupDate}
                onChange={(e) =>
                  onUpdateGroceryList({
                    ...groceryList,
                    pickupDate: e.target.value,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="rounded-lg border border-stone-300 px-2 py-1 text-xs font-semibold text-stone-800"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onRebuildFromPlan}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync from Dinners
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={walmartCount === 0}
            onClick={() =>
              copyText(
                formatSparkyPrompt(groceryList.items, profile),
                `Copied ${walmartCount} Walmart item(s) for Sparky`
              )
            }
            className="flex items-center justify-center gap-2 rounded-xl bg-[#0071dc] px-4 py-3 text-sm font-bold text-white disabled:opacity-40"
          >
            <Copy className="h-4 w-4" />
            Copy for Walmart Sparky ({walmartCount})
          </button>

          {separateCount > 0 && (
            <button
              type="button"
              onClick={() =>
                copyText(
                  formatSeparateStoreList(groceryList.items, profile),
                  `Copied ${separateCount} ${profile.separateStoreName || "Separate"} item(s)`
                )
              }
              className="flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-bold text-white"
            >
              <Copy className="h-4 w-4" />
              Copy {profile.separateStoreName || "Aldi"} List ({separateCount})
            </button>
          )}
        </div>

        {copiedBanner && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
            <Check className="h-4 w-4" />
            {copiedBanner} — paste into Walmart Sparky chat.
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
          <button
            type="button"
            onClick={() => setShowRouting(!showRouting)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Store Routing (Walmart vs {profile.separateStoreName || "Aldi"})
          </button>

          {checkedCount > 0 && (
            <button
              type="button"
              onClick={onFinishPickup}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b4332] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Finish Pickup ({checkedCount} → Pantry)
            </button>
          )}
        </div>

        {showRouting && (
          <div className="mt-3 space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-3">
            <p className="text-xs text-stone-600">
              Toggle aisles (such as <strong>Produce</strong>) off Walmart to exclude them from the Sparky copy button.
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {GROCERY_CATEGORIES.map((cat) => {
                const route = profile.storeRouting[cat] ?? "walmart";
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      onToggleCategoryRoute(cat, route === "walmart" ? "separate" : "walmart")
                    }
                    className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs font-medium ring-1 ring-black/5"
                  >
                    <span>{cat}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-bold ${
                        route === "walmart"
                          ? "bg-blue-100 text-blue-900"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {route === "walmart" ? "Walmart" : profile.separateStoreName || "Aldi"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-black/5">
        <div className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Add extra item..."
            className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={newQty}
            onChange={(e) => setNewQty(e.target.value)}
            placeholder="Qty"
            className="w-20 rounded-xl border border-stone-300 px-2.5 py-2 text-sm"
          />
          <select
            aria-label="Category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as GroceryCategory)}
            className="w-28 rounded-xl border border-stone-300 px-2 py-2 text-xs"
          >
            {GROCERY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Add grocery item"
            onClick={addManualItem}
            className="rounded-xl bg-[#1b4332] px-3 text-white"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
      </section>

      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-500">
          Your Friday list is empty. Generate a meal plan or tap <strong>Sync from Dinners</strong> above.
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map((group) => {
            const isSeparate = (profile.storeRouting[group.category] ?? "walmart") === "separate";
            return (
              <section
                key={group.category}
                className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-stone-900">{group.category}</h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isSeparate ? "bg-amber-100 text-amber-900" : "bg-blue-50 text-blue-800"
                    }`}
                  >
                    {isSeparate ? profile.separateStoreName || "Aldi" : "Walmart"}
                  </span>
                </div>

                <div className="divide-y divide-stone-100">
                  {group.items.map((item) => (
                    <div key={item.id} className="flex items-center gap-2.5 py-2.5">
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => updateItem(item.id, { checked: e.target.checked })}
                        className="h-5 w-5 shrink-0 rounded accent-[#1b4332]"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium ${
                            item.checked ? "line-through text-stone-400" : "text-stone-900"
                          }`}
                        >
                          {item.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-500">
                          <input
                            type="text"
                            value={item.quantity}
                            onChange={(e) => updateItem(item.id, { quantity: e.target.value })}
                            className="w-24 rounded border border-stone-200 px-1.5 py-0.5 text-xs text-stone-700"
                          />
                          {item.mealTitles && item.mealTitles.length > 0 && (
                            <span className="truncate">{item.mealTitles.join(", ")}</span>
                          )}
                        </div>
                      </div>

                      {!isSeparate && (
                        <a
                          href={walmartSearchUrl(item)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5 text-xs font-semibold text-blue-800"
                        >
                          Walmart
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => deleteItem(item.id)}
                        className="rounded-lg p-1.5 text-stone-400 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
