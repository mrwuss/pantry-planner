import { useState } from "react";
import { AlertTriangle, Camera, Check, Images, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import {
  GROCERY_CATEGORIES,
  KitchenProfile,
  LocalSettings,
  PantryData,
  ScanIdentifiedDraft,
  ScanObscuredDraft,
  ScanResultDraft,
  StockLevel,
} from "../types/models";
import { CompressedPhoto, compressImageToJpegBase64, scanKitchenPhotos } from "../lib/gemini";

interface ScanTabProps {
  profile: KitchenProfile;
  pantry: PantryData;
  settings: LocalSettings;
  isConfigured: boolean;
  onOpenKitchenSetup: () => void;
  onSaveScanResult: (draft: ScanResultDraft) => Promise<void>;
}

export function ScanTab({
  profile,
  pantry,
  settings,
  isConfigured,
  onOpenKitchenSetup,
  onSaveScanResult,
}: ScanTabProps) {
  const [zone, setZone] = useState(profile.storageZones[0] || "Freezer 1");
  const [photos, setPhotos] = useState<CompressedPhoto[]>([]);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<ScanResultDraft | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError("");
    try {
      const compressed = await Promise.all(
        Array.from(fileList).map((f) => compressImageToJpegBase64(f))
      );
      setPhotos((prev) => [...prev, ...compressed]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read selected photos.");
    }
  }

  async function handleAnalyze() {
    if (photos.length === 0) return;
    setScanning(true);
    setError("");
    try {
      const result = await scanKitchenPhotos(settings, photos, zone, profile, pantry);
      setDraft(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo scan failed.");
    } finally {
      setScanning(false);
    }
  }

  function updateIdentified(tempId: string, patch: Partial<ScanIdentifiedDraft>) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            identified: prev.identified.map((it) =>
              it.tempId === tempId ? { ...it, ...patch } : it
            ),
          }
        : null
    );
  }

  function updateObscured(tempId: string, patch: Partial<ScanObscuredDraft>) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            obscured: prev.obscured.map((it) =>
              it.tempId === tempId ? { ...it, ...patch } : it
            ),
          }
        : null
    );
  }

  async function handleCommit() {
    if (!draft) return;
    setSaving(true);
    setError("");
    try {
      await onSaveScanResult(draft);
      setDraft(null);
      setPhotos([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save scanned items.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {!isConfigured && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">Gemini & GitHub setup required</p>
          <button
            type="button"
            onClick={onOpenKitchenSetup}
            className="mt-2 rounded-xl bg-[#1b4332] px-3.5 py-2 text-xs font-semibold text-white"
          >
            Configure in Kitchen Tab
          </button>
        </div>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <h2 className="text-base font-bold text-stone-900">1. Choose Storage Zone</h2>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {profile.storageZones.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZone(z)}
              className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                zone === z
                  ? "bg-[#1b4332] text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              {z}
            </button>
          ))}
        </div>

        <h2 className="mt-4 text-base font-bold text-stone-900">2. Add Photos for {zone}</h2>
        <p className="mt-0.5 text-xs text-stone-500">
          Snap multiple shelves or freezer layers in one batch; Gemini deduplicates across angles.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1b4332] px-4 py-3 text-sm font-semibold text-white">
            <Camera className="h-4 w-4" />
            Take Photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.currentTarget.value = "";
              }}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-stone-300 bg-stone-50 px-4 py-3 text-sm font-semibold text-stone-800">
            <Images className="h-4 w-4" />
            Pick Multiple
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>

        {photos.length > 0 && (
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p, idx) => (
                <div key={idx} className="relative overflow-hidden rounded-xl border border-stone-200">
                  <img src={p.previewUrl} alt={`Upload ${idx + 1}`} className="h-24 w-full object-cover" />
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={scanning || !isConfigured}
              onClick={handleAnalyze}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {scanning ? `Scanning ${photos.length} photo(s)...` : `Analyze ${photos.length} Photo(s) with Gemini`}
            </button>
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">{error}</p>
        )}
      </section>

      {draft && (
        <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-stone-900">
              Review Scan ({draft.zone})
            </h2>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="text-xs font-semibold text-stone-500"
            >
              Discard
            </button>
          </div>

          <div className="space-y-2.5">
            {draft.identified.map((item) => (
              <div
                key={item.tempId}
                className={`rounded-xl border p-3 ${
                  item.safetyStatus === "banned"
                    ? "border-red-300 bg-red-50/70"
                    : item.safetyStatus === "needs-check"
                    ? "border-amber-300 bg-amber-50/70"
                    : "border-stone-200 bg-stone-50/60"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={item.include}
                    onChange={(e) => updateIdentified(item.tempId, { include: e.target.checked })}
                    className="mt-1 h-5 w-5 rounded accent-[#1b4332]"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateIdentified(item.tempId, { name: e.target.value })}
                        className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm font-semibold"
                      />
                      {item.matchedExistingId && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
                          Updates existing
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="flex items-center rounded-lg border border-stone-300 bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            updateIdentified(item.tempId, { quantity: Math.max(1, item.quantity - 1) })
                          }
                          className="px-2.5 py-1.5 font-bold"
                        >
                          -
                        </button>
                        <span className="flex-1 text-center font-semibold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateIdentified(item.tempId, { quantity: item.quantity + 1 })}
                          className="px-2.5 py-1.5 font-bold"
                        >
                          +
                        </button>
                      </div>

                      <input
                        type="text"
                        value={item.packageSize}
                        onChange={(e) => updateIdentified(item.tempId, { packageSize: e.target.value })}
                        placeholder="Size (e.g. 1 lb)"
                        className="rounded-lg border border-stone-300 bg-white px-2 py-1.5"
                      />

                      <select
                        value={item.level}
                        onChange={(e) =>
                          updateIdentified(item.tempId, { level: e.target.value as StockLevel })
                        }
                        className="rounded-lg border border-stone-300 bg-white px-2 py-1.5"
                      >
                        <option value="full">Full</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={item.category}
                        onChange={(e) =>
                          updateIdentified(item.tempId, {
                            category: e.target.value as (typeof GROCERY_CATEGORIES)[number],
                          })
                        }
                        className="rounded-lg border border-stone-300 bg-white px-2 py-1"
                      >
                        {GROCERY_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1 text-stone-700">
                        <input
                          type="checkbox"
                          checked={item.isFreezerMeat}
                          onChange={(e) =>
                            updateIdentified(item.tempId, { isFreezerMeat: e.target.checked })
                          }
                        />
                        Freezer meat
                      </label>
                    </div>

                    {(item.safetyStatus === "needs-check" || item.safetyStatus === "banned") && (
                      <div className="rounded-lg bg-white/90 p-2 text-xs">
                        <p className="flex items-center gap-1 font-semibold text-amber-900">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {item.safetyReason || "Check label for onion powder, rosemary, or cloves"}
                        </p>
                        <div className="mt-1.5 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateIdentified(item.tempId, {
                                safetyStatus: "safe",
                                include: true,
                                safetyReason: "Marked safe (no banned spices)",
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-900"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Safe (Remember)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateIdentified(item.tempId, {
                                safetyStatus: "banned",
                                include: false,
                                safetyReason: "Contains banned spice/onion",
                              })
                            }
                            className="rounded-lg bg-red-100 px-2.5 py-1 font-semibold text-red-900"
                          >
                            Contains Banned
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {draft.obscured.length > 0 && (
            <div className="border-t border-stone-200 pt-3">
              <h3 className="text-sm font-bold text-stone-800">Obscured / Label Turned Away</h3>
              <p className="text-xs text-stone-500">Check to include after verifying, or leave unchecked to skip.</p>
              <div className="mt-2 space-y-2">
                {draft.obscured.map((obs) => (
                  <label
                    key={obs.tempId}
                    className="flex items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={obs.include}
                      onChange={(e) => updateObscured(obs.tempId, { include: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded accent-[#1b4332]"
                    />
                    <div className="flex-1 space-y-1">
                      <input
                        type="text"
                        value={obs.guess}
                        onChange={(e) => updateObscured(obs.tempId, { guess: e.target.value })}
                        className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1 font-semibold"
                      />
                      {obs.locationHint && <p className="text-stone-500">{obs.locationHint}</p>}
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          {draft.ignoredNonFood.length > 0 && (
            <p className="text-xs text-stone-500">
              Ignored non-food: {draft.ignoredNonFood.join(", ")}
            </p>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={handleCommit}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1b4332] py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {saving ? "Saving & Syncing..." : `Save to ${draft.zone}`}
          </button>
        </section>
      )}
    </div>
  );
}
