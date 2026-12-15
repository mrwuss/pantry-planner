import { useMemo, useState } from "react";
import { Plus, Search, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import {
  GROCERY_CATEGORIES,
  GroceryCategory,
  KitchenProfile,
  PantryData,
  PantryItem,
  StockLevel,
} from "../types/models";

interface PantryTabProps {
  profile: KitchenProfile;
  pantry: PantryData;
  onUpdateItem: (item: PantryItem) => void;
  onAddItem: (item: Omit<PantryItem, "id" | "updatedAt">) => void;
  onDeleteItem: (id: string) => void;
}

const NEXT_LEVEL: Record<StockLevel, StockLevel> = {
  full: "medium",
  medium: "low",
  low: "out",
  out: "full",
};

const LEVEL_STYLES: Record<StockLevel, string> = {
  full: "bg-emerald-100 text-emerald-900",
  medium: "bg-sky-100 text-sky-900",
  low: "bg-amber-100 text-amber-900",
  out: "bg-red-100 text-red-900",
};

export function PantryTab({
  profile,
  pantry,
  onUpdateItem,
  onAddItem,
  onDeleteItem,
}: PantryTabProps) {
  const [search, setSearch] = useState("");
  const [zoneFilter, setZoneFilter] = useState<string>("All");
  const [onlyLow, setOnlyLow] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  const [newName, setNewName] = useState("");
  const [newZone, setNewZone] = useState(profile.storageZones[0] || "Freezer 1");
  const [newCategory, setNewCategory] = useState<GroceryCategory>("Meat");
  const [newQty, setNewQty] = useState(1);
  const [newUnit, setNewUnit] = useState("pack");
  const [newSize, setNewSize] = useState("~1 lb");

  const stats = useMemo(() => {
    const freezerPacks = pantry.items
      .filter((i) => i.isFreezerMeat && i.level !== "out")
      .reduce((acc, i) => acc + i.quantity, 0);
    const lowCount = pantry.items.filter((i) => i.level === "low" || i.level === "out").length;
    const checkCount = pantry.items.filter((i) => i.safetyStatus === "needs-check").length;
    return { total: pantry.items.length, freezerPacks, lowCount, checkCount };
  }, [pantry.items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pantry.items.filter((item) => {
      if (zoneFilter !== "All" && item.zone !== zoneFilter) return false;
      if (onlyLow && item.level !== "low" && item.level !== "out" && item.safetyStatus !== "needs-check") {
        return false;
      }
      if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [pantry.items, zoneFilter, onlyLow, search]);

  function handleCreate() {
    if (!newName.trim()) return;
    onAddItem({
      name: newName.trim(),
      zone: newZone,
      category: newCategory,
      quantity: Math.max(1, newQty),
      unit: newUnit.trim() || "item",
      packageSize: newSize.trim() || undefined,
      level: "full",
      isFreezerMeat: newZone.toLowerCase().includes("freezer") || newCategory === "Meat",
      safetyStatus: "safe",
    });
    setNewName("");
    setShowAdd(false);
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/5">
          <p className="text-lg font-extrabold text-[#1b4332]">{stats.freezerPacks}</p>
          <p className="text-[11px] font-medium text-stone-500">Freezer Packs</p>
        </div>
        <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/5">
          <p className="text-lg font-extrabold text-stone-900">{stats.total}</p>
          <p className="text-[11px] font-medium text-stone-500">Tracked Items</p>
        </div>
        <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/5">
          <p className="text-lg font-extrabold text-amber-700">
            {stats.lowCount + stats.checkCount}
          </p>
          <p className="text-[11px] font-medium text-stone-500">Low / Verify</p>
        </div>
      </div>

      <section className="space-y-2.5 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-black/5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search beef, pork, spices..."
              className="w-full rounded-xl border border-stone-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#1b4332] px-3 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {["All", ...profile.storageZones].map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZoneFilter(z)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                zoneFilter === z ? "bg-[#1b4332] text-white" : "bg-stone-100 text-stone-700"
              }`}
            >
              {z}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOnlyLow(!onlyLow)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              onlyLow ? "bg-amber-600 text-white" : "bg-amber-50 text-amber-800"
            }`}
          >
            Low / Verify
          </button>
        </div>

        {showAdd && (
          <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Item name (e.g. Ground Beef, Pork Ribs)"
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newZone}
                onChange={(e) => setNewZone(e.target.value)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-2"
              >
                {profile.storageZones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as GroceryCategory)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-2"
              >
                {GROCERY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={1}
                value={newQty}
                onChange={(e) => setNewQty(Number(e.target.value) || 1)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-2"
              />
              <input
                type="text"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                placeholder="pack / jar"
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-2"
              />
              <input
                type="text"
                value={newSize}
                onChange={(e) => setNewSize(e.target.value)}
                placeholder="~1 lb"
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-2"
              />
            </div>
            <button
              type="button"
              onClick={handleCreate}
              className="w-full rounded-lg bg-[#1b4332] py-2 text-sm font-semibold text-white"
            >
              Save Item
            </button>
          </div>
        )}
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-500">
          No pantry items match this filter yet. Head to <strong>Scan</strong> to photograph a freezer, fridge, or cabinet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-black/5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-bold text-stone-900">{item.name}</h3>
                    {item.safetyStatus === "needs-check" && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateItem({
                            ...item,
                            safetyStatus: "safe",
                            safetyNote: "Verified safe",
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                      >
                        <ShieldAlert className="h-3 w-3" />
                        Verify Blend
                      </button>
                    )}
                    {item.safetyStatus === "banned" && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                        Contains Banned
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500">
                    {item.zone} · {item.category}
                    {item.packageSize ? ` · ${item.packageSize}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  aria-label={`Delete ${item.name}`}
                  onClick={() => onDeleteItem(item.id)}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center rounded-xl border border-stone-200 bg-stone-50 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        const nextQty = Math.max(0, item.quantity - 1);
                        onUpdateItem({
                          ...item,
                          quantity: nextQty,
                          level: nextQty === 0 ? "out" : item.level,
                          updatedAt: new Date().toISOString(),
                        });
                      }}
                      className="px-2.5 py-1.5 font-bold"
                    >
                      -
                    </button>
                    <span className="px-2 font-semibold">
                      {item.quantity} {item.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextQty = item.quantity + 1;
                        onUpdateItem({
                          ...item,
                          quantity: nextQty,
                          level: item.level === "out" ? "full" : item.level,
                          updatedAt: new Date().toISOString(),
                        });
                      }}
                      className="px-2.5 py-1.5 font-bold"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateItem({
                        ...item,
                        level: NEXT_LEVEL[item.level],
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold capitalize ${
                      LEVEL_STYLES[item.level]
                    }`}
                  >
                    {item.level}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {item.safetyStatus === "safe" && (
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateItem({
                        ...item,
                        restockOnFriday: !item.restockOnFriday,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold ${
                      item.restockOnFriday
                        ? "bg-[#1b4332] text-white"
                        : "border border-stone-200 text-stone-600"
                    }`}
                  >
                    {item.restockOnFriday ? "On Friday List" : "+ Restock Fri"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
