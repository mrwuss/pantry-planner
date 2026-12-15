import { LocalSettings } from "../types/models";
import { DEFAULT_LOCAL_SETTINGS } from "./defaults";
import { fromBase64Utf8, toBase64Utf8 } from "./githubSync";

const PAIR_PREFIX = "pair=";

export function encodePairingHash(settings: LocalSettings): string {
  const payload = {
    o: settings.githubOwner,
    r: settings.githubRepo,
    t: settings.githubToken,
    g: settings.geminiApiKey,
    m: settings.geminiModel,
  };
  const b64 = toBase64Utf8(JSON.stringify(payload))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `#${PAIR_PREFIX}${b64}`;
}

export function decodePairingHash(hashOrUrl: string): LocalSettings | null {
  if (!hashOrUrl) return null;
  const trimmed = hashOrUrl.trim();
  const hashIdx = trimmed.indexOf("#");
  const clean = hashIdx >= 0 ? trimmed.slice(hashIdx + 1) : trimmed;
  if (!clean.startsWith(PAIR_PREFIX)) return null;
  const b64url = clean.slice(PAIR_PREFIX.length);
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  try {
    const parsed = JSON.parse(fromBase64Utf8(b64)) as {
      o?: string;
      r?: string;
      t?: string;
      g?: string;
      m?: string;
    };
    return {
      githubOwner: parsed.o || DEFAULT_LOCAL_SETTINGS.githubOwner,
      githubRepo: parsed.r || DEFAULT_LOCAL_SETTINGS.githubRepo,
      githubToken: parsed.t || "",
      geminiApiKey: parsed.g || "",
      geminiModel: parsed.m || DEFAULT_LOCAL_SETTINGS.geminiModel,
    };
  } catch {
    return null;
  }
}
