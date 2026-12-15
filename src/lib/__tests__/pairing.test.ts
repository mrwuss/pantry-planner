import { describe, expect, it } from "vitest";
import { decodePairingHash, encodePairingHash } from "../pairing";

describe("pairing hash encode/decode", () => {
  it("round-trips local settings cleanly", () => {
    const input = {
      githubOwner: "mrwuss",
      githubRepo: "pantry-planner-data",
      githubToken: "github_pat_example123",
      geminiApiKey: "AIzaSyExampleKey456",
      geminiModel: "gemini-flash-latest",
    };
    const hash = encodePairingHash(input);
    expect(hash.startsWith("#pair=")).toBe(true);
    expect(decodePairingHash(hash)).toEqual(input);
    expect(decodePairingHash(`https://mrwuss.github.io/pantry-planner/${hash}`)).toEqual(input);
    expect(decodePairingHash("#other=123")).toBeNull();
  });
});
