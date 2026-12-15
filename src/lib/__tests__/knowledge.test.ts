import { describe, expect, it } from "vitest";
import { DEFAULT_KITCHEN_PROFILE } from "../defaults";
import { formatKitchenKnowledgeForLlm, getExpandedExclusionVariants } from "../knowledge";

describe("kitchen knowledge normalization & LLM compiler", () => {
  it("expands canonical exclusions into hidden culinary derivatives", () => {
    const variants = getExpandedExclusionVariants(["onion", "cloves", "rosemary"]);
    expect(variants).toContain("onion powder");
    expect(variants).toContain("dehydrated onion");
    expect(variants).toContain("french onion");
    expect(variants).toContain("herbes de provence");
    expect(variants).toContain("garam masala");
    expect(variants).toContain("pumpkin pie spice");
  });

  it("compiles a clean LLM knowledge prompt without slang and reflects profile edits", () => {
    const prompt = formatKitchenKnowledgeForLlm(DEFAULT_KITCHEN_PROFILE, "plan");
    expect(prompt.toLowerCase()).not.toContain("potpourri");
    expect(prompt).toContain("HOUSEHOLD KITCHEN KNOWLEDGE");
    expect(prompt).toContain("onion powder");
    expect(prompt).toContain("Permitted ONLY when fully cooked");

    const custom = {
      ...DEFAULT_KITCHEN_PROFILE,
      hardExclusions: ["cilantro"],
      cookedOnly: ["spinach"],
    };
    const customPrompt = formatKitchenKnowledgeForLlm(custom, "scan");
    expect(customPrompt).toContain("cilantro");
    expect(customPrompt).toContain("spinach: Permitted ONLY when fully cooked");
    expect(customPrompt).toContain("Scanner Guidance");
  });
});
