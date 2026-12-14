import { normalizeText } from "@/lib/utils";
import type { CanonicalProductSpec } from "@/types/dealsense";
import type { RawRetailerExtraction } from "@/agents/agent2-search";

export interface ProductMatchAssessment {
  is_exact_match: boolean;
  match_confidence: number; // 0 to 100
  matched_variant: string | null;
  mismatch_reasons: string[];
  rejected_as_accessory_or_used: boolean;
}

const ACCESSORY_KEYWORDS = [
  "back cover",
  "phone case",
  "silicone case",
  "magsafe case",
  "bumper case",
  "flip cover",
  "tempered glass",
  "screen protector",
  "screen guard",
  "camera lens protector",
  "charging cable",
  "usb-c cable",
  "power adapter",
  "wall charger",
  "laptop sleeve",
  "laptop bag",
  "backpack",
  "cooling pad",
  "skin wrap",
  "vinyl skin",
  "docking station",
];

const REFURBISHED_KEYWORDS = [
  "renewed",
  "refurbished",
  "open box",
  "open-box",
  "pre-owned",
  "preowned",
  "used",
  "second hand",
  "unboxed",
];

const MODEL_QUALIFIER_TOKENS = [
  "pro max",
  "pro",
  "plus",
  "ultra",
  "fe",
  "edge",
  "lite",
  "mini",
  "max",
  "air",
  "fold",
  "flip",
  "16e",
  "se",
];

function extractStorageGbFromString(text: string): number | null {
  const tb = text.match(/\b([124])\s*tb\b/i);
  if (tb) return Number(tb[1]) * 1024;
  const gbMatches = [...text.matchAll(/\b(64|128|256|512|1024)\s*gb\b/gi)];
  if (gbMatches.length > 0) {
    // Prefer standard storage sizes (64, 128, 256, 512, 1024)
    return Number(gbMatches[gbMatches.length - 1][1]);
  }
  return null;
}

function extractRamGbFromString(text: string): number | null {
  const explicit = text.match(
    /\b(4|6|8|12|16|18|24|32|36|48|64)\s*gb\s*(?:ram|memory|unified|lpddr\d*|ddr\d*)\b/i
  );
  if (explicit) return Number(explicit[1]);
  const combo = text.match(
    /\b(4|6|8|12|16|18|24|32)\s*(?:gb)?\s*[\/+]\s*(?:64|128|256|512|1024|1\s*tb)/i
  );
  if (combo) return Number(combo[1]);
  return null;
}

/**
 * Agent 3: Product Matching Agent
 * Ensures equivalent brand, model, RAM, storage, colour, and new condition.
 */
export function runProductMatchingAgent(
  spec: CanonicalProductSpec,
  raw: RawRetailerExtraction
): ProductMatchAssessment {
  const title = raw.listed_title ?? "";
  const combined = `${title} ${raw.matched_variant ?? ""} ${raw.selected_ram ?? ""} ${raw.selected_storage ?? ""} ${raw.selected_colour ?? ""} ${raw.condition ?? ""}`;
  const lowerCombined = normalizeText(combined);
  const lowerTitle = normalizeText(title);
  const lowerModel = normalizeText(spec.model);

  const mismatchReasons: string[] = [];
  let confidence = 100;
  let rejectedAsAccessoryOrUsed = false;

  if (!title.trim()) {
    return {
      is_exact_match: false,
      match_confidence: 0,
      matched_variant: null,
      mismatch_reasons: ["Product title missing from extracted listing."],
      rejected_as_accessory_or_used: false,
    };
  }

  // 1. Accessory check
  for (const kw of ACCESSORY_KEYWORDS) {
    if (lowerTitle.includes(kw) && !lowerModel.includes(kw)) {
      mismatchReasons.push(`Rejected accessory listing ("${kw}" found in title).`);
      rejectedAsAccessoryOrUsed = true;
      confidence = 0;
      break;
    }
  }

  // 2. Refurbished / Renewed check
  for (const kw of REFURBISHED_KEYWORDS) {
    if (lowerCombined.includes(kw)) {
      mismatchReasons.push(`Rejected non-new condition ("${kw}" detected).`);
      rejectedAsAccessoryOrUsed = true;
      confidence = Math.min(confidence, 15);
      break;
    }
  }

  // 3. Brand check
  if (spec.brand) {
    const brandLower = spec.brand.toLowerCase();
    if (!lowerTitle.includes(brandLower)) {
      // Apple products like "iPhone 16" or "MacBook Air" don't always start with "Apple"
      const appleImplicit =
        brandLower === "apple" &&
        (/\biphone\b|\bmacbook\b|\bipad\b/.test(lowerTitle));
      if (!appleImplicit) {
        mismatchReasons.push(`Brand mismatch: expected ${spec.brand}.`);
        confidence -= 35;
      }
    }
  }

  // 4. Core model & qualifier check (e.g. iPhone 16 vs iPhone 16 Pro; S25 vs S25 Ultra)
  const modelTokens = lowerModel
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !["the", "with", "and"].includes(t));

  for (const token of modelTokens) {
    if (!lowerTitle.includes(token)) {
      mismatchReasons.push(`Model token "${token}" missing in listing title.`);
      confidence -= 25;
    }
  }

  // Check unexpected tier qualifiers in listing title that user did NOT ask for
  for (const qual of MODEL_QUALIFIER_TOKENS) {
    const inUserModel = new RegExp(`\\b${qual}\\b`, "i").test(lowerModel);
    const inTitle = new RegExp(`\\b${qual}\\b`, "i").test(lowerTitle);
    if (inTitle && !inUserModel) {
      // Allow "plus" if user wrote "+"
      if (qual === "plus" && spec.model.includes("+")) continue;
      // Allow "pro" / "air" if part of processor like "M4 Pro" only if user didn't ask for base MacBook
      mismatchReasons.push(
        `Model tier mismatch: listing is "${qual}" variant, requested "${spec.model}".`
      );
      confidence -= 45;
    }
  }

  // 5. Storage check
  const foundStorageGb =
    extractStorageGbFromString(raw.selected_storage ?? "") ??
    extractStorageGbFromString(combined);
  if (spec.storage_gb) {
    if (foundStorageGb && foundStorageGb !== spec.storage_gb) {
      mismatchReasons.push(
        `Storage mismatch: requested ${spec.storage_label}, listing shows ${foundStorageGb === 1024 ? "1 TB" : `${foundStorageGb} GB`}.`
      );
      confidence -= 45;
    } else if (!foundStorageGb) {
      mismatchReasons.push(
        `Storage capacity (${spec.storage_label}) could not be confirmed on the product page.`
      );
      confidence -= 22;
    }
  }

  // 6. RAM check
  const foundRamGb =
    extractRamGbFromString(raw.selected_ram ?? "") ??
    extractRamGbFromString(combined);
  if (spec.ram_gb) {
    if (foundRamGb && foundRamGb !== spec.ram_gb) {
      mismatchReasons.push(
        `RAM mismatch: requested ${spec.ram_gb} GB, listing shows ${foundRamGb} GB.`
      );
      confidence -= 35;
    } else if (!foundRamGb && spec.category === "laptop") {
      mismatchReasons.push(
        `Laptop RAM (${spec.ram_gb} GB) could not be confirmed on the product page.`
      );
      confidence -= 20;
    }
  }

  // 7. Colour check (when user specified colour)
  if (spec.colour) {
    const reqColour = spec.colour.toLowerCase();
    const selColour = (raw.selected_colour ?? "").toLowerCase();
    const colourSource = selColour || lowerTitle;
    if (!colourSource.includes(reqColour)) {
      // Check if an explicitly different colour appears in selected_colour
      if (selColour && selColour.length >= 3) {
        mismatchReasons.push(
          `Colour mismatch: requested ${spec.colour}, listing shows ${raw.selected_colour}.`
        );
        confidence -= 25;
      } else {
        mismatchReasons.push(
          `Requested colour (${spec.colour}) could not be explicitly confirmed.`
        );
        confidence -= 15;
      }
    }
  }

  const clampedConfidence = Math.max(0, Math.min(100, confidence));
  const variantParts = [
    raw.selected_ram || (foundRamGb ? `${foundRamGb} GB RAM` : null),
    raw.selected_storage ||
      (foundStorageGb
        ? foundStorageGb === 1024
          ? "1 TB"
          : `${foundStorageGb} GB`
        : null),
    raw.selected_colour || null,
  ].filter(Boolean);

  const matchedVariant =
    raw.matched_variant?.trim() ||
    (variantParts.length > 0 ? variantParts.join(" · ") : null);

  const hasHardMismatch =
    rejectedAsAccessoryOrUsed ||
    mismatchReasons.some(
      (r) =>
        r.includes("mismatch") ||
        r.includes("Rejected")
    );

  return {
    is_exact_match: !hasHardMismatch && clampedConfidence >= 75,
    match_confidence: clampedConfidence,
    matched_variant: matchedVariant,
    mismatch_reasons: mismatchReasons,
    rejected_as_accessory_or_used: rejectedAsAccessoryOrUsed,
  };
}
