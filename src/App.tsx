import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  Package,
  RefreshCw,
  Settings,
  ShoppingCart,
  UtensilsCrossed,
} from "lucide-react";
import { GroceryTab } from "./components/GroceryTab";
import { KitchenTab } from "./components/KitchenTab";
import { MealPlanTab } from "./components/MealPlanTab";
import { PantryTab } from "./components/PantryTab";
import { ScanTab } from "./components/ScanTab";
import {
  createEmptyGroceryList,
  createEmptyMealPlan,
  createEmptyPantry,
  DEFAULT_KITCHEN_PROFILE,
  DEFAULT_LOCAL_SETTINGS,
  getMondayOfWeekIso,
} from "./lib/defaults";
import { generateWeeklyMealPlan, swapSingleMeal } from "./lib/gemini";
import {
  DATA_PATHS,
  mergeById,
  mergePantry,
  RemoteShas,
  syncAllFromGitHub,
  writeJsonFile,
} from "./lib/githubSync";
import { buildGroceryListFromPlan } from "./lib/grocery";
import { decodePairingHash } from "./lib/pairing";
import { normalizeBlendKey } from "./lib/safety";
import {
  GroceryCategory,
  GroceryListData,
  KitchenProfile,
  LocalSettings,
  MealPlanData,
  PantryData,
  PantryItem,
  PlannedMeal,
  ScanResultDraft,
  StoreRoute,
  SyncState,
} from "./types/models";

type TabId = "dinner" | "scan" | "pantry" | "friday" | "kitchen";

const SETTINGS_STORAGE_KEY = "pantry_planner_settings_v1";
const CACHE_STORAGE_KEY = "pantry_planner_cache_v1";

function loadLocalSettings(): LocalSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_LOCAL_SETTINGS;
    return { ...DEFAULT_LOCAL_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_LOCAL_SETTINGS;
  }
}

interface CachedHouseholdData {
  profile: KitchenProfile;
  pantry: PantryData;
  mealPlan: MealPlanData;
  groceryList: GroceryListData;
}

function loadCachedData(): CachedHouseholdData {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as CachedHouseholdData;
    }
  } catch {
    // ignore corrupt local cache
  }
  return {
    profile: DEFAULT_KITCHEN_PROFILE,
    pantry: createEmptyPantry(),
    mealPlan: createEmptyMealPlan(),
    groceryList: createEmptyGroceryList(),
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("dinner");
  const [settings, setSettings] = useState<LocalSettings>(() => {
    const paired = decodePairingHash(window.location.hash);
    if (paired) {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(paired));
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      return paired;
    }
    return loadLocalSettings();
  });

  const initialCache = loadCachedData();
  const [profile, setProfile] = useState<KitchenProfile>(initialCache.profile);
  const [pantry, setPantry] = useState<PantryData>(initialCache.pantry);
  const [mealPlan, setMealPlan] = useState<MealPlanData>(initialCache.mealPlan);
  const [groceryList, setGroceryList] = useState<GroceryListData>(initialCache.groceryList);
  const [shas, setShas] = useState<RemoteShas>({
    profile: null,
    pantry: null,
    mealPlan: null,
    groceryList: null,
  });

  const [syncState, setSyncState] = useState<SyncState>("setup");
  const [bannerError, setBannerError] = useState("");
  const [pairBanner, setPairBanner] = useState(() =>
    decodePairingHash(window.location.hash) ? "Phone paired from setup link. Syncing household data..." : ""
  );
  const [busyMealAction, setBusyMealAction] = useState(false);

  const isConfigured = Boolean(settings.githubToken.trim() && settings.geminiApiKey.trim());

  const openKitchenSetup = useCallback(() => {
    setActiveTab("kitchen");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    localStorage.setItem(
      CACHE_STORAGE_KEY,
      JSON.stringify({ profile, pantry, mealPlan, groceryList })
    );
  }, [profile, pantry, mealPlan, groceryList]);

  const handleSyncNow = useCallback(
    async (overrideSettings?: LocalSettings) => {
      const cfg = overrideSettings || settings;
      if (!cfg.githubToken.trim() || !cfg.githubRepo.trim() || !cfg.githubOwner.trim()) {
        setSyncState("setup");
        return;
      }
      setSyncState("syncing");
      setBannerError("");
      try {
        const bundle = await syncAllFromGitHub(cfg);
        setProfile(bundle.profile);
        setPantry(bundle.pantry);
        setMealPlan(bundle.mealPlan);
        setGroceryList(bundle.groceryList);
        setShas(bundle.shas);
        setSyncState("synced");
      } catch (err) {
        setSyncState(navigator.onLine ? "error" : "offline");
        setBannerError(err instanceof Error ? err.message : "Sync failed.");
      }
    },
    [settings]
  );

  useEffect(() => {
    if (settings.githubToken.trim()) {
      handleSyncNow(settings);
    } else {
      setSyncState("setup");
    }
    // Run on mount / token change only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.githubToken]);

  const applyPairingUrl = useCallback(
    (hashOrUrl: string): boolean => {
      const paired = decodePairingHash(hashOrUrl);
      if (!paired) return false;
      setSettings(paired);
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(paired));
      setPairBanner(`Paired with ${paired.githubOwner}/${paired.githubRepo}. Syncing...`);
      setTimeout(() => setPairBanner(""), 5000);
      void handleSyncNow(paired);
      return true;
    },
    [handleSyncNow]
  );

  useEffect(() => {
    const onHashChange = () => {
      if (applyPairingUrl(window.location.hash)) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [applyPairingUrl]);

  function saveSettings(next: LocalSettings) {
    setSettings(next);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  }

  async function persistProfile(next: KitchenProfile) {
    setProfile(next);
    if (!settings.githubToken.trim()) return;
    setSyncState("syncing");
    const res = await writeJsonFile(
      settings,
      DATA_PATHS.profile,
      next,
      shas.profile,
      "chore(profile): update kitchen knowledge"
    );
    setShas((s) => ({ ...s, profile: res.sha }));
    setSyncState("synced");
  }

  async function persistPantry(next: PantryData, msg = "chore(pantry): update inventory", waitForSave = false) {
    if (!waitForSave) setPantry(next);
    if (!settings.githubToken.trim()) {
      if (waitForSave) setPantry(next);
      return true;
    }
    setSyncState("syncing");
    try {
      const res = await writeJsonFile(
        settings,
        DATA_PATHS.pantry,
        next,
        shas.pantry,
        msg,
        mergePantry
      );
      setPantry(res.data);
      setShas((s) => ({ ...s, pantry: res.sha }));
      setSyncState("synced");
    } catch (err) {
      setSyncState("error");
      setBannerError(err instanceof Error ? err.message : "Pantry sync failed.");
      return false;
    }
    return true;
  }

  async function persistMealPlan(next: MealPlanData, msg = "chore(meals): update meal plan") {
    setMealPlan(next);
    if (!settings.githubToken.trim()) return;
    setSyncState("syncing");
    try {
      const res = await writeJsonFile(
        settings,
        DATA_PATHS.mealPlan,
        next,
        shas.mealPlan,
        msg,
        (remote, local) => ({
          ...local,
          recentHistory: [...local.recentHistory, ...remote.recentHistory].slice(0, 40),
        })
      );
      setShas((s) => ({ ...s, mealPlan: res.sha }));
      setSyncState("synced");
    } catch (err) {
      setSyncState("error");
      setBannerError(err instanceof Error ? err.message : "Meal plan sync failed.");
    }
  }

  async function persistGroceryList(next: GroceryListData, msg = "chore(grocery): update Friday list") {
    setGroceryList(next);
    if (!settings.githubToken.trim()) return;
    setSyncState("syncing");
    try {
      const res = await writeJsonFile(
        settings,
        DATA_PATHS.groceryList,
        next,
        shas.groceryList,
        msg,
        (remote, local) => ({
          pickupDate: local.pickupDate || remote.pickupDate,
          items: mergeById(remote.items, local.items),
          updatedAt: new Date().toISOString(),
        })
      );
      setGroceryList(res.data);
      setShas((s) => ({ ...s, groceryList: res.sha }));
      setSyncState("synced");
    } catch (err) {
      setSyncState("error");
      setBannerError(err instanceof Error ? err.message : "Grocery sync failed.");
    }
  }

  async function handleSaveScanResult(draft: ScanResultDraft) {
    const now = new Date().toISOString();
    const nextItems = [...pantry.items];
    const nextBlends = { ...pantry.verifiedBlends };

    for (const item of draft.identified) {
      if (item.verifiedByUser && (item.safetyStatus === "safe" || item.safetyStatus === "banned")) {
        nextBlends[normalizeBlendKey(item.name)] = {
          status: item.safetyStatus,
          note: item.safetyReason,
          checkedAt: now,
        };
      }
      if (!item.include) continue;

      if (item.matchedExistingId) {
        const idx = nextItems.findIndex((p) => p.id === item.matchedExistingId);
        if (idx >= 0) {
          nextItems[idx] = {
            ...nextItems[idx],
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            packageSize: item.packageSize || nextItems[idx].packageSize,
            level: item.level,
            isFreezerMeat: item.isFreezerMeat,
            safetyStatus: item.safetyStatus,
            safetyNote: item.safetyReason,
            updatedAt: now,
          };
          continue;
        }
      }

      nextItems.unshift({
        id: `itm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: item.name,
        zone: draft.zone,
        category: item.category,
        quantity: item.quantity,
        unit: item.unit,
        packageSize: item.packageSize || undefined,
        level: item.level,
        isFreezerMeat: item.isFreezerMeat,
        safetyStatus: item.safetyStatus,
        safetyNote: item.safetyReason || undefined,
        notes: item.notes || undefined,
        updatedAt: now,
      });
    }

    for (const obs of draft.obscured) {
      if (!obs.include || !obs.guess.trim()) continue;
      nextItems.unshift({
        id: `itm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: obs.guess.trim(),
        zone: draft.zone,
        category: obs.category,
        quantity: obs.quantity,
        unit: obs.unit,
        level: obs.level,
        safetyStatus: "needs-check",
        updatedAt: now,
      });
    }

    const saved = await persistPantry(
      { ...pantry, items: nextItems, verifiedBlends: nextBlends, updatedAt: now },
      `feat(pantry): scan ${draft.zone}`,
      true
    );
    if (!saved) throw new Error("Scan not saved. Keep this tab open and retry when connected.");
    setActiveTab("pantry");
  }

  async function handleGenerateWeek(nights: number, extraRequest: string, cookingStyle: KitchenProfile["cookingStyle"]) {
    setBusyMealAction(true);
    setBannerError("");
    try {
      const meals = await generateWeeklyMealPlan(
        settings,
        { ...profile, cookingStyle },
        pantry,
        mealPlan.recentHistory,
        nights,
        extraRequest
      );
      const nextPlan: MealPlanData = {
        ...mealPlan,
        cookingStyle,
        weekOf: getMondayOfWeekIso(),
        meals,
        updatedAt: new Date().toISOString(),
      };
      await persistMealPlan(nextPlan, "feat(meals): generate weekly plan");
      const nextGrocery = buildGroceryListFromPlan(nextPlan, pantry, groceryList);
      await persistGroceryList(nextGrocery, "feat(grocery): sync Friday pickup list");
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Meal generation failed.");
    } finally {
      setBusyMealAction(false);
    }
  }

  async function handleSwapMeal(mealId: string, note: string) {
    setBusyMealAction(true);
    setBannerError("");
    try {
      const replacement = await swapSingleMeal(settings, { ...profile, cookingStyle: mealPlan.cookingStyle ?? "any" }, pantry, mealPlan, mealId, note);
      const nextPlan: MealPlanData = {
        ...mealPlan,
        meals: mealPlan.meals.map((m) => (m.id === mealId ? replacement : m)),
        updatedAt: new Date().toISOString(),
      };
      await persistMealPlan(nextPlan, "feat(meals): swap dinner");
      const nextGrocery = buildGroceryListFromPlan(nextPlan, pantry, groceryList);
      await persistGroceryList(nextGrocery, "chore(grocery): update after meal swap");
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Could not swap meal.");
    } finally {
      setBusyMealAction(false);
    }
  }

  async function handleMarkCooked(mealId: string) {
    const meal = mealPlan.meals.find((m) => m.id === mealId);
    if (!meal) return;
    const now = new Date().toISOString();

    const nextPlan: MealPlanData = {
      ...mealPlan,
      meals: mealPlan.meals.map((m) =>
        m.id === mealId ? { ...m, status: "cooked", cookedAt: now } : m
      ),
      recentHistory: [
        { title: meal.title, proteinCut: meal.proteinCut, cookedAt: now },
        ...mealPlan.recentHistory,
      ].slice(0, 40),
      updatedAt: now,
    };

    const usedIds = new Set(
      meal.ingredients.map((i) => i.fromPantryItemId).filter((v): v is string => Boolean(v))
    );
    const nextPantryItems = pantry.items.map((item) => {
      if (!usedIds.has(item.id)) return item;
      if (item.isFreezerMeat || item.unit === "pack") {
        const nextQty = Math.max(0, item.quantity - 1);
        return {
          ...item,
          quantity: nextQty,
          level: nextQty === 0 ? ("out" as const) : item.level,
          updatedAt: now,
        };
      }
      return item;
    });

    await persistMealPlan(nextPlan, `feat(meals): mark cooked ${meal.title}`);
    if (usedIds.size > 0) {
      await persistPantry(
        { ...pantry, items: nextPantryItems, updatedAt: now },
        `chore(pantry): decrement used items for ${meal.title}`
      );
    }
  }

  function handleToggleFavorite(meal: PlannedMeal) {
    const exists = mealPlan.favorites.some((f) => f.title === meal.title);
    const nextFavs = exists
      ? mealPlan.favorites.filter((f) => f.title !== meal.title)
      : [{ ...meal, isFavorite: true }, ...mealPlan.favorites];
    void persistMealPlan({
      ...mealPlan,
      favorites: nextFavs,
      updatedAt: new Date().toISOString(),
    });
  }

  async function handleFinishPickup() {
    const now = new Date().toISOString();
    const checked = groceryList.items.filter((i) => i.checked);
    if (checked.length === 0) return;

    const nextItems = [...pantry.items];
    for (const groc of checked) {
      const idx = nextItems.findIndex(
        (p) => p.name.toLowerCase() === groc.name.toLowerCase()
      );
      if (idx >= 0) {
        nextItems[idx] = {
          ...nextItems[idx],
          quantity: nextItems[idx].quantity + 1,
          level: "full",
          restockOnFriday: false,
          updatedAt: now,
        };
      } else {
        nextItems.unshift({
          id: `itm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: groc.name,
          zone: groc.category === "Frozen" ? "Freezer 1" : groc.category === "Dairy & Refrigerated" ? "Fridge" : "Pantry",
          category: groc.category,
          quantity: 1,
          unit: "item",
          packageSize: groc.quantity,
          level: "full",
          safetyStatus: "safe",
          updatedAt: now,
        });
      }
    }

    const restocked = await persistPantry(
      { ...pantry, items: nextItems, updatedAt: now },
      "feat(pantry): restock from Friday pickup",
      true
    );
    if (!restocked) return;
    await persistGroceryList(
      {
        ...groceryList,
        items: groceryList.items.filter((i) => !i.checked),
        updatedAt: now,
      },
      "chore(grocery): clear picked-up items"
    );
  }

  const syncBadge = {
    setup: { text: "Setup Needed", cls: "bg-amber-200 text-amber-950" },
    synced: { text: "Synced", cls: "bg-emerald-200/90 text-emerald-950" },
    syncing: { text: "Syncing...", cls: "bg-sky-200 text-sky-950" },
    offline: { text: "Offline", cls: "bg-stone-300 text-stone-900" },
    error: { text: "Sync Error", cls: "bg-red-200 text-red-950" },
  }[syncState];

  return (
    <div className="min-h-screen pb-24">
      <header className="sticky top-0 z-30 bg-[#1b4332] px-4 py-3 text-white shadow-sm">
        <div className="mx-auto flex max-w-xl items-center justify-between">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight">Pantry Planner</h1>
            <p className="text-[11px] text-emerald-100/80">{profile.defaultServings} Servings · Friday Pickup</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (syncState === "setup" || !isConfigured) {
                openKitchenSetup();
              } else {
                void handleSyncNow();
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${syncBadge.cls}`}
          >
            <RefreshCw className={`h-3 w-3 ${syncState === "syncing" ? "animate-spin" : ""}`} />
            {syncBadge.text}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-3.5 py-4">
        {pairBanner && (
          <div className="mb-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-950">
            {pairBanner}
          </div>
        )}
        {!isConfigured && activeTab !== "kitchen" && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
            <div>
              <p className="font-bold">Setup needed to scan &amp; sync</p>
              <p className="text-amber-900">Add your GitHub token &amp; Gemini key, or paste a pairing link.</p>
            </div>
            <button
              type="button"
              onClick={openKitchenSetup}
              className="shrink-0 rounded-xl bg-[#1b4332] px-3.5 py-2 font-bold text-white"
            >
              Open Setup
            </button>
          </div>
        )}
        {bannerError && (
          <div className="mb-3 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-900">
            {bannerError}
          </div>
        )}

        {activeTab === "dinner" && (
          <MealPlanTab
            profile={profile}
            mealPlan={mealPlan}
            isConfigured={isConfigured}
            busy={busyMealAction}
            onGenerateWeek={handleGenerateWeek}
            onSwapMeal={handleSwapMeal}
            onToggleThawed={(mealId) => {
              void persistMealPlan({
                ...mealPlan,
                meals: mealPlan.meals.map((m) =>
                  m.id === mealId ? { ...m, thawed: !m.thawed } : m
                ),
                updatedAt: new Date().toISOString(),
              });
            }}
            onMarkCooked={(mealId) => void handleMarkCooked(mealId)}
            onToggleFavorite={handleToggleFavorite}
            onAddFavoriteToWeek={(fav) => {
              const copy: PlannedMeal = {
                ...fav,
                id: `meal-${Date.now()}`,
                dayLabel: "Added Night",
                status: "planned",
                thawed: false,
              };
              void persistMealPlan({
                ...mealPlan,
                meals: [...mealPlan.meals, copy],
                updatedAt: new Date().toISOString(),
              });
            }}
          />
        )}

        {activeTab === "scan" && (
          <ScanTab
            profile={profile}
            pantry={pantry}
            settings={settings}
            isConfigured={isConfigured}
            onSaveScanResult={handleSaveScanResult}
          />
        )}

        {activeTab === "pantry" && (
          <PantryTab
            profile={profile}
            pantry={pantry}
            onUpdateItem={(updated) => {
              const now = new Date().toISOString();
              const nextBlends = { ...pantry.verifiedBlends };
              if (updated.safetyStatus === "safe" || updated.safetyStatus === "banned") {
                nextBlends[normalizeBlendKey(updated.name)] = {
                  status: updated.safetyStatus,
                  note: updated.safetyNote,
                  checkedAt: now,
                };
              }
              void persistPantry({
                ...pantry,
                items: pantry.items.map((it) => (it.id === updated.id ? updated : it)),
                verifiedBlends: nextBlends,
                updatedAt: now,
              });
            }}
            onAddItem={(draftItem: Omit<PantryItem, "id" | "updatedAt">) => {
              const now = new Date().toISOString();
              const created: PantryItem = {
                ...draftItem,
                id: `itm-${Date.now()}`,
                updatedAt: now,
              };
              void persistPantry({
                ...pantry,
                items: [created, ...pantry.items],
                updatedAt: now,
              });
            }}
            onDeleteItem={(id) => {
              void persistPantry({
                ...pantry,
                deletedAt: { ...pantry.deletedAt, [id]: new Date().toISOString() },
                items: pantry.items.filter((it) => it.id !== id),
                updatedAt: new Date().toISOString(),
              });
            }}
          />
        )}

        {activeTab === "friday" && (
          <GroceryTab
            profile={profile}
            groceryList={groceryList}
            onUpdateGroceryList={(next) => void persistGroceryList(next)}
            onRebuildFromPlan={() => {
              const rebuilt = buildGroceryListFromPlan(mealPlan, pantry, groceryList);
              void persistGroceryList(rebuilt, "chore(grocery): rebuild from plan & low stock");
            }}
            onToggleCategoryRoute={(category: GroceryCategory, route: StoreRoute) => {
              void persistProfile({
                ...profile,
                storeRouting: { ...profile.storeRouting, [category]: route },
                updatedAt: new Date().toISOString(),
              });
            }}
            onFinishPickup={() => void handleFinishPickup()}
          />
        )}

        {activeTab === "kitchen" && (
          <KitchenTab
            profile={profile}
            settings={settings}
            isConfigured={isConfigured}
            onSaveProfile={persistProfile}
            onSaveSettings={saveSettings}
            onSyncNow={() => handleSyncNow()}
            onApplyPairingUrl={applyPairingUrl}
          />
        )}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {(
            [
              { id: "dinner", label: "Dinner", Icon: UtensilsCrossed },
              { id: "scan", label: "Scan", Icon: Camera },
              { id: "pantry", label: "Pantry", Icon: Package },
              { id: "friday", label: "Friday", Icon: ShoppingCart },
              { id: "kitchen", label: "Kitchen", Icon: Settings },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${
                  active ? "text-[#1b4332]" : "text-stone-500"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.5]" : ""}`} />
                {label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
