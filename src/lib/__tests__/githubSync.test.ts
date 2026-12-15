import { describe, expect, it } from "vitest";
import { fromBase64Utf8, mergeById, toBase64Utf8 } from "../githubSync";

describe("githubSync helpers", () => {
  it("round-trips UTF-8 text cleanly through base64", () => {
    const text = "½ cup honey · jalapeño · 350°F 🍲";
    expect(fromBase64Utf8(toBase64Utf8(text))).toBe(text);
  });

  it("merges remote and local items keeping newest updatedAt per id", () => {
    const remote = [
      { id: "a", val: "old", updatedAt: "2026-12-14T10:00:00Z" },
      { id: "b", val: "remote-newer", updatedAt: "2026-12-14T12:00:00Z" },
    ];
    const local = [
      { id: "a", val: "local-newer", updatedAt: "2026-12-14T11:00:00Z" },
      { id: "b", val: "local-older", updatedAt: "2026-12-14T09:00:00Z" },
      { id: "c", val: "new-local", updatedAt: "2026-12-14T12:00:00Z" },
    ];
    const merged = mergeById(remote, local);
    const byId = Object.fromEntries(merged.map((x) => [x.id, x.val]));
    expect(byId).toEqual({
      a: "local-newer",
      b: "remote-newer",
      c: "new-local",
    });
  });
});
