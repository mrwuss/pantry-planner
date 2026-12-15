import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Eye, EyeOff, Plus, QrCode, RefreshCw, Save, X } from "lucide-react";
import { DEFAULT_GEMINI_MODELS } from "../lib/defaults";
import { testGeminiConnection } from "../lib/gemini";
import { testGitHubConnection } from "../lib/githubSync";
import { encodePairingHash } from "../lib/pairing";
import { KitchenProfile, LocalSettings } from "../types/models";

interface KitchenTabProps {
  profile: KitchenProfile;
  settings: LocalSettings;
  isConfigured: boolean;
  onSaveProfile: (next: KitchenProfile) => Promise<void>;
  onSaveSettings: (next: LocalSettings) => void;
  onSyncNow: () => Promise<void>;
  onApplyPairingUrl: (hashOrUrl: string) => boolean;
}

export function KitchenTab({
  profile,
  settings,
  isConfigured,
  onSaveProfile,
  onSaveSettings,
  onSyncNow,
  onApplyPairingUrl,
}: KitchenTabProps) {
  const [draftProfile, setDraftProfile] = useState<KitchenProfile>(profile);
  const [draftSettings, setDraftSettings] = useState<LocalSettings>(settings);
  const [pairingInput, setPairingInput] = useState("");
  const [newExclusion, setNewExclusion] = useState("");
  const [newCookedOnly, setNewCookedOnly] = useState("");
  const [newZone, setNewZone] = useState("");
  const [showGhToken, setShowGhToken] = useState(false);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const [showPairModal, setShowPairModal] = useState(false);
  const [pairUrl, setPairUrl] = useState("");
  const [pairQrDataUrl, setPairQrDataUrl] = useState("");

  useEffect(() => {
    setDraftProfile(profile);
  }, [profile]);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  async function openPairingModal() {
    const base = window.location.href.split("#")[0];
    const url = `${base}${encodePairingHash(draftSettings)}`;
    setPairUrl(url);
    const qr = await QRCode.toDataURL(url, { width: 260, margin: 2 });
    setPairQrDataUrl(qr);
    setShowPairModal(true);
  }

  async function handleSaveKnowledge() {
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      await onSaveProfile({ ...draftProfile, updatedAt: new Date().toISOString() });
      setStatusMsg("Kitchen Knowledge saved & synced to GitHub.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save knowledge.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTestConnections() {
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      onSaveSettings(draftSettings);
      const ghMsg = await testGitHubConnection(draftSettings);
      const gemMsg = await testGeminiConnection(draftSettings);
      setStatusMsg(`${ghMsg} | ${gemMsg}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Connection test failed.");
    } finally {
      setBusy(false);
    }
  }

  const knowledgeSection = (
    <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <div>
          <h2 className="text-base font-bold text-stone-900">Kitchen Knowledge (Synced)</h2>
          <p className="text-xs text-stone-500">
            Shared between both phones and injected into every Gemini photo scan & dinner plan.
          </p>
        </div>

        <div>
          <label className="text-xs font-bold uppercase tracking-wide text-stone-600">
            Never Use (Hard Exclusions)
          </label>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {draftProfile.hardExclusions.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-900"
              >
                {item}
                <button
                  type="button"
                  aria-label={`Remove ${item}`}
                  onClick={() =>
                    setDraftProfile({
                      ...draftProfile,
                      hardExclusions: draftProfile.hardExclusions.filter((x) => x !== item),
                    })
                  }
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newExclusion}
              onChange={(e) => setNewExclusion(e.target.value)}
              placeholder="Add banned ingredient or spice..."
              className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newExclusion.trim()) return;
                setDraftProfile({
                  ...draftProfile,
                  hardExclusions: [...draftProfile.hardExclusions, newExclusion.trim()],
                });
                setNewExclusion("");
              }}
              className="rounded-xl bg-stone-800 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold uppercase tracking-wide text-stone-600">
            Cooked Only (Never Raw)
          </label>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {draftProfile.cookedOnly.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900"
              >
                {item}
                <button
                  type="button"
                  aria-label={`Remove ${item}`}
                  onClick={() =>
                    setDraftProfile({
                      ...draftProfile,
                      cookedOnly: draftProfile.cookedOnly.filter((x) => x !== item),
                    })
                  }
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newCookedOnly}
              onChange={(e) => setNewCookedOnly(e.target.value)}
              placeholder="Add cooked-only item..."
              className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newCookedOnly.trim()) return;
                setDraftProfile({
                  ...draftProfile,
                  cookedOnly: [...draftProfile.cookedOnly, newCookedOnly.trim()],
                });
                setNewCookedOnly("");
              }}
              className="rounded-xl bg-stone-800 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-stone-600">Servings</span>
            <select
              value={draftProfile.defaultServings}
              onChange={(e) =>
                setDraftProfile({ ...draftProfile, defaultServings: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2"
            >
              {[2, 4, 6].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-600">Nights/Wk</span>
            <select
              value={draftProfile.defaultNightsPerWeek}
              onChange={(e) =>
                setDraftProfile({
                  ...draftProfile,
                  defaultNightsPerWeek: Number(e.target.value),
                })
              }
              className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2"
            >
              {[3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-600">Other Store</span>
            <input
              type="text"
              value={draftProfile.separateStoreName}
              onChange={(e) =>
                setDraftProfile({ ...draftProfile, separateStoreName: e.target.value })
              }
              className="w-full rounded-xl border border-stone-300 px-2.5 py-2"
            />
          </label>
        </div>

        <div>
          <label className="text-xs font-bold uppercase tracking-wide text-stone-600">
            Storage Zones
          </label>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {draftProfile.storageZones.map((z) => (
              <span
                key={z}
                className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-800"
              >
                {z}
                <button
                  type="button"
                  onClick={() =>
                    setDraftProfile({
                      ...draftProfile,
                      storageZones: draftProfile.storageZones.filter((x) => x !== z),
                    })
                  }
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newZone}
              onChange={(e) => setNewZone(e.target.value)}
              placeholder="Add zone (e.g. Garage Shelf)..."
              className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newZone.trim()) return;
                setDraftProfile({
                  ...draftProfile,
                  storageZones: [...draftProfile.storageZones, newZone.trim()],
                });
                setNewZone("");
              }}
              className="rounded-xl bg-stone-800 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold uppercase tracking-wide text-stone-600">
            Household Notes (Freezers, Preferences, Stores)
          </label>
          <textarea
            rows={5}
            value={draftProfile.householdNotes}
            onChange={(e) =>
              setDraftProfile({ ...draftProfile, householdNotes: e.target.value })
            }
            className="mt-1.5 w-full rounded-xl border border-stone-300 p-3 text-xs leading-relaxed"
          />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleSaveKnowledge}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1b4332] py-2.5 text-sm font-bold text-white disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          Save & Sync Knowledge
        </button>
      </section>
  );

  const connectionSection = (
      <section
        className={`space-y-3 rounded-2xl bg-white p-4 shadow-sm ${
          !isConfigured ? "ring-2 ring-amber-400" : "ring-1 ring-black/5"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-stone-900">Connection & Pairing (This Phone)</h2>
            <p className="text-xs text-stone-500">
              Stored only in this browser. Never pushed to GitHub.
            </p>
          </div>
          <div className="flex gap-1.5 text-[11px] font-bold">
            <span
              className={`rounded-full px-2 py-0.5 ${
                draftSettings.githubToken.trim()
                  ? "bg-emerald-100 text-emerald-900"
                  : "bg-amber-100 text-amber-900"
              }`}
            >
              GitHub: {draftSettings.githubToken.trim() ? "OK" : "Missing"}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 ${
                draftSettings.geminiApiKey.trim()
                  ? "bg-emerald-100 text-emerald-900"
                  : "bg-amber-100 text-amber-900"
              }`}
            >
              Gemini: {draftSettings.geminiApiKey.trim() ? "OK" : "Missing"}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
          <p className="font-semibold text-stone-800">Quick Connect via Pairing Link</p>
          <div className="mt-1.5 flex gap-2">
            <input
              type="text"
              value={pairingInput}
              onChange={(e) => setPairingInput(e.target.value)}
              placeholder="Paste pairing link or #pair=... here"
              className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => {
                setErrorMsg("");
                if (onApplyPairingUrl(pairingInput)) {
                  setPairingInput("");
                  setStatusMsg("Pairing link applied and syncing.");
                } else {
                  setErrorMsg("Invalid pairing link. Paste the full URL or #pair=... text.");
                }
              }}
              className="rounded-lg bg-[#1b4332] px-3 py-1.5 font-bold text-white"
            >
              Apply
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-stone-600">GitHub Owner</span>
            <input
              type="text"
              value={draftSettings.githubOwner}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, githubOwner: e.target.value.trim() })
              }
              className="w-full rounded-xl border border-stone-300 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-600">Private Data Repo</span>
            <input
              type="text"
              value={draftSettings.githubRepo}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, githubRepo: e.target.value.trim() })
              }
              className="w-full rounded-xl border border-stone-300 px-3 py-2"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-stone-600">GitHub Fine-Grained Token (Data Repo Only)</span>
          <div className="flex gap-1.5">
            <input
              type={showGhToken ? "text" : "password"}
              value={draftSettings.githubToken}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, githubToken: e.target.value.trim() })
              }
              placeholder="github_pat_..."
              className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => setShowGhToken(!showGhToken)}
              className="rounded-xl border border-stone-300 px-3 text-stone-600"
            >
              {showGhToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-stone-600">Gemini API Key</span>
          <div className="flex gap-1.5">
            <input
              type={showGeminiKey ? "text" : "password"}
              value={draftSettings.geminiApiKey}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, geminiApiKey: e.target.value.trim() })
              }
              placeholder="AIza..."
              className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => setShowGeminiKey(!showGeminiKey)}
              className="rounded-xl border border-stone-300 px-3 text-stone-600"
            >
              {showGeminiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-stone-600">Gemini Model</span>
          <select
            value={draftSettings.geminiModel}
            onChange={(e) =>
              setDraftSettings({ ...draftSettings, geminiModel: e.target.value })
            }
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          >
            {DEFAULT_GEMINI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onSaveSettings(draftSettings);
              setStatusMsg("Settings saved on this phone.");
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-stone-900 py-2.5 text-xs font-bold text-white"
          >
            <Check className="h-4 w-4" />
            Save Keys
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleTestConnections}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 py-2.5 text-xs font-bold text-stone-800"
          >
            Test Both
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              onSaveSettings(draftSettings);
              await onSyncNow();
              setStatusMsg("Synced with GitHub.");
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white py-2.5 text-xs font-bold text-stone-800"
          >
            <RefreshCw className="h-4 w-4" />
            Sync Now
          </button>
          <button
            type="button"
            onClick={openPairingModal}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white"
          >
            <QrCode className="h-4 w-4" />
            Pair 2nd Phone
          </button>
        </div>

        {statusMsg && (
          <p className="rounded-xl bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-900">
            {statusMsg}
          </p>
        )}
        {errorMsg && (
          <p className="rounded-xl bg-red-50 p-2.5 text-xs font-semibold text-red-900">
            {errorMsg}
          </p>
        )}
      </section>
  );

  return (
    <div className="space-y-4">
      {!isConfigured ? (
        <>
          {connectionSection}
          {knowledgeSection}
        </>
      ) : (
        <>
          {knowledgeSection}
          {connectionSection}
        </>
      )}

      {showPairModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 text-center shadow-xl">
            <h3 className="text-base font-bold text-stone-900">Scan on Phone #2</h3>
            <p className="text-xs text-stone-600">
              Open your Android camera on the second phone and scan this QR code to load the shared repo, token, and Gemini key locally.
            </p>
            {pairQrDataUrl && (
              <img src={pairQrDataUrl} alt="Pair QR code" className="mx-auto rounded-xl border border-stone-200" />
            )}
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(pairUrl);
                setStatusMsg("Pairing link copied.");
              }}
              className="w-full rounded-xl border border-stone-300 py-2 text-xs font-semibold text-stone-800"
            >
              Copy Pairing Link Instead
            </button>
            <button
              type="button"
              onClick={() => setShowPairModal(false)}
              className="w-full rounded-xl bg-[#1b4332] py-2.5 text-sm font-bold text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
