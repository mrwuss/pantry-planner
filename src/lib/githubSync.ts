import {
  GroceryListData,
  KitchenProfile,
  LocalSettings,
  MealPlanData,
  PantryData,
} from "../types/models";
import {
  createEmptyGroceryList,
  createEmptyMealPlan,
  createEmptyPantry,
  DEFAULT_KITCHEN_PROFILE,
} from "./defaults";

export const DATA_PATHS = {
  profile: "profile.json",
  pantry: "pantry.json",
  mealPlan: "meal-plan.json",
  groceryList: "grocery-list.json",
} as const;

export interface RemoteShas {
  profile: string | null;
  pantry: string | null;
  mealPlan: string | null;
  groceryList: string | null;
}

export interface SyncBundle {
  profile: KitchenProfile;
  pantry: PantryData;
  mealPlan: MealPlanData;
  groceryList: GroceryListData;
  shas: RemoteShas;
}

export function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function fromBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function mergeById<T extends { id: string; updatedAt: string }>(
  remote: T[],
  local: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of remote) {
    map.set(item.id, item);
  }
  for (const item of local) {
    const existing = map.get(item.id);
    if (!existing || item.updatedAt >= existing.updatedAt) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export function mergePantry(remote: PantryData, local: PantryData): PantryData {
  const deletedAt = { ...remote.deletedAt };
  for (const [id, time] of Object.entries(local.deletedAt ?? {})) {
    if (!deletedAt[id] || time > deletedAt[id]) deletedAt[id] = time;
  }
  const verifiedBlends = { ...remote.verifiedBlends };
  for (const [key, entry] of Object.entries(local.verifiedBlends)) {
    if (!verifiedBlends[key] || entry.checkedAt > verifiedBlends[key].checkedAt) {
      verifiedBlends[key] = entry;
    }
  }
  return {
    items: mergeById(remote.items, local.items).filter(
      (item) => !deletedAt[item.id] || item.updatedAt > deletedAt[item.id]
    ),
    deletedAt,
    verifiedBlends,
    updatedAt: new Date().toISOString(),
  };
}

function buildHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function contentsUrl(settings: LocalSettings, filePath: string): string {
  return `https://api.github.com/repos/${encodeURIComponent(settings.githubOwner)}/${encodeURIComponent(settings.githubRepo)}/contents/${filePath}`;
}

export async function readJsonFile<T>(
  settings: LocalSettings,
  filePath: string
): Promise<{ data: T | null; sha: string | null }> {
  const res = await fetch(contentsUrl(settings, filePath), {
    headers: buildHeaders(settings.githubToken),
    cache: "no-store",
  });
  if (res.status === 404) {
    return { data: null, sha: null };
  }
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`GitHub read ${filePath} failed (${res.status}): ${msg}`);
  }
  const body = (await res.json()) as { content?: string; sha: string };
  if (!body.content) {
    return { data: null, sha: body.sha };
  }
  const decoded = fromBase64Utf8(body.content);
  return { data: JSON.parse(decoded) as T, sha: body.sha };
}

export async function writeJsonFile<T>(
  settings: LocalSettings,
  filePath: string,
  data: T,
  sha: string | null,
  message: string,
  mergeFn?: (remote: T, local: T) => T
): Promise<{ data: T; sha: string }> {
  const attemptPut = async (payload: T, currentSha: string | null) => {
    const body: Record<string, string> = {
      message,
      content: toBase64Utf8(JSON.stringify(payload, null, 2) + "\n"),
    };
    if (currentSha) body.sha = currentSha;
    return fetch(contentsUrl(settings, filePath), {
      method: "PUT",
      headers: {
        ...buildHeaders(settings.githubToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  };

  let res = await attemptPut(data, sha);
  if ((res.status === 409 || res.status === 422) && mergeFn) {
    const latest = await readJsonFile<T>(settings, filePath);
    const merged = latest.data ? mergeFn(latest.data, data) : data;
    res = await attemptPut(merged, latest.sha);
    if (res.ok) {
      const okJson = (await res.json()) as { content: { sha: string } };
      return { data: merged, sha: okJson.content.sha };
    }
  }
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`GitHub write ${filePath} failed (${res.status}): ${msg}`);
  }
  const okJson = (await res.json()) as { content: { sha: string } };
  return { data, sha: okJson.content.sha };
}

export async function testGitHubConnection(settings: LocalSettings): Promise<string> {
  if (!settings.githubOwner || !settings.githubRepo || !settings.githubToken) {
    throw new Error("GitHub owner, repo, and token are required.");
  }
  const url = `https://api.github.com/repos/${encodeURIComponent(settings.githubOwner)}/${encodeURIComponent(settings.githubRepo)}`;
  const res = await fetch(url, {
    headers: buildHeaders(settings.githubToken),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub repo check failed (${res.status}): ${text}`);
  }
  const repo = (await res.json()) as { full_name: string; private: boolean };
  return `Connected to ${repo.full_name} (${repo.private ? "private" : "public"})`;
}

export async function syncAllFromGitHub(settings: LocalSettings): Promise<SyncBundle> {
  const [profileRes, pantryRes, mealPlanRes, groceryRes] = await Promise.all([
    readJsonFile<KitchenProfile>(settings, DATA_PATHS.profile),
    readJsonFile<PantryData>(settings, DATA_PATHS.pantry),
    readJsonFile<MealPlanData>(settings, DATA_PATHS.mealPlan),
    readJsonFile<GroceryListData>(settings, DATA_PATHS.groceryList),
  ]);

  let profile = profileRes.data;
  let profileSha = profileRes.sha;
  if (!profile) {
    const seeded = { ...DEFAULT_KITCHEN_PROFILE, updatedAt: new Date().toISOString() };
    const written = await writeJsonFile(
      settings,
      DATA_PATHS.profile,
      seeded,
      null,
      "chore(data): seed default kitchen profile"
    );
    profile = written.data;
    profileSha = written.sha;
  }

  let pantry = pantryRes.data;
  let pantrySha = pantryRes.sha;
  if (!pantry) {
    const written = await writeJsonFile(
      settings,
      DATA_PATHS.pantry,
      createEmptyPantry(),
      null,
      "chore(data): initialize empty pantry"
    );
    pantry = written.data;
    pantrySha = written.sha;
  }

  let mealPlan = mealPlanRes.data;
  let mealPlanSha = mealPlanRes.sha;
  if (!mealPlan) {
    const written = await writeJsonFile(
      settings,
      DATA_PATHS.mealPlan,
      createEmptyMealPlan(),
      null,
      "chore(data): initialize empty meal plan"
    );
    mealPlan = written.data;
    mealPlanSha = written.sha;
  }

  let groceryList = groceryRes.data;
  let grocerySha = groceryRes.sha;
  if (!groceryList) {
    const written = await writeJsonFile(
      settings,
      DATA_PATHS.groceryList,
      createEmptyGroceryList(),
      null,
      "chore(data): initialize empty grocery list"
    );
    groceryList = written.data;
    grocerySha = written.sha;
  }

  return {
    profile,
    pantry,
    mealPlan,
    groceryList,
    shas: {
      profile: profileSha,
      pantry: pantrySha,
      mealPlan: mealPlanSha,
      groceryList: grocerySha,
    },
  };
}
