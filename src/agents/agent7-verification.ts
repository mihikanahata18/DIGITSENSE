import { runTinyFishExtraction } from "@/lib/tinyfish";
import { formatIST, isValidHttpUrl, parseINRPrice } from "@/lib/utils";
import type { CanonicalProductSpec, RetailerResult } from "@/types/dealsense";
import type { OutputSchema } from "@tiny-fish/sdk";
import { runProductMatchingAgent } from "@/agents/agent3-matching";
import { runPriceExtractionAgent } from "@/agents/agent4-price";
import { runBankOfferExtractionAgent } from "@/agents/agent5-offers";
import { runPriceCalculationAgent } from "@/agents/agent6-calculator";
import type { RawRetailerExtraction } from "@/agents/agent2-search";

const VERIFICATION_SCHEMA: OutputSchema = {
  type: "object",
  properties: {
    found: { type: "boolean" },
    blocked: { type: "boolean" },
    captcha_detected: { type: "boolean" },
    failure_reason: { type: "string", nullable: true },
    listed_title: { type: "string", nullable: true },
    selected_ram: { type: "string", nullable: true },
    selected_storage: { type: "string", nullable: true },
    selected_colour: { type: "string", nullable: true },
    listed_price_primary: { type: "string", nullable: true },
    listed_price_recheck: { type: "string", nullable: true },
    mrp: { type: "string", nullable: true },
    seller: { type: "string", nullable: true },
    availability: { type: "string", nullable: true },
    in_stock: { type: "boolean", nullable: true },
    delivery_estimate: { type: "string", nullable: true },
    product_url: { type: "string", nullable: true },
    offers: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string", nullable: true },
          issuing_bank: { type: "string", nullable: true },
          instrument: { type: "string", nullable: true },
          benefit_type: { type: "string", nullable: true },
          amount_or_percentage: { type: "string", nullable: true },
          maximum_discount_inr: { type: "string", nullable: true },
          minimum_order_value_inr: { type: "string", nullable: true },
          conditions: { type: "string", nullable: true },
        },
      },
    },
  },
  required: ["found"],
};

/**
 * Agent 7: Verification Agent
 * Re-opens a shortlisted retailer's exact product URL to reconfirm variant,
 * live selling price, seller, stock availability, and bank offers before final recommendation.
 */
export async function runVerificationAgentForRetailer(params: {
  candidate: RetailerResult;
  spec: CanonicalProductSpec;
  onProgress?: (msg: string) => void;
}): Promise<RetailerResult> {
  const { candidate, spec } = params;

  if (!isValidHttpUrl(candidate.product_url)) {
    return {
      ...candidate,
      verification_status: "Unverified",
      verification_notes: [
        ...candidate.verification_notes,
        "Cannot re-verify: direct product URL was missing or invalid.",
      ],
    };
  }

  const goal = `Re-open this exact product page and verify live pricing and variant details.
Expected product: ${spec.canonical_label}
${spec.pincode ? `Expected pincode (if editable): ${spec.pincode}` : ""}
Instructions:
1. Confirm the page loads without CAPTCHA/block. If blocked, return { "found": false, "blocked": true, "captcha_detected": true, "failure_reason": "Blocked during verification" }.
2. Confirm the currently selected RAM, storage, and colour variant.
3. Read the current selling price twice (listed_price_primary and listed_price_recheck), MRP, seller name, availability, delivery estimate, and current URL.
4. Re-check the visible bank/card offers section (especially for ${spec.bank ?? "major banks"}).
5. Return strictly accurate live values.`;

  const outcome = await runTinyFishExtraction<RawRetailerExtraction>({
    url: candidate.product_url,
    goal,
    outputSchema: VERIFICATION_SCHEMA,
    browserProfile: "stealth",
    useIndiaProxy: true,
    maxSteps: 12,
    timeoutMs: 65000,
    callbacks: {
      onProgress: (p) => params.onProgress?.(p),
    },
  });

  const verifiedAt = new Date().toISOString();
  const verifiedAtIst = formatIST(verifiedAt);

  if (!outcome.ok || !outcome.result) {
    return {
      ...candidate,
      retrieved_at: verifiedAt,
      retrieved_at_ist: verifiedAtIst,
      verification_status:
        candidate.verification_status === "Verified"
          ? "Partially verified"
          : candidate.verification_status,
      verification_notes: [
        ...candidate.verification_notes,
        `Re-verification pass could not confirm page (${outcome.error_message ?? "timeout"}).`,
      ],
    };
  }

  const raw = outcome.result;
  if (raw.blocked || raw.captcha_detected) {
    return {
      ...candidate,
      retrieved_at: verifiedAt,
      retrieved_at_ist: verifiedAtIst,
      verification_status: "Partially verified",
      verification_notes: [
        ...candidate.verification_notes,
        `Re-verification pass encountered access restriction: ${raw.failure_reason ?? "CAPTCHA/bot check"}.`,
      ],
    };
  }

  // Re-evaluate variant matching, price normalisation, offers, and deterministic math
  const match = runProductMatchingAgent(spec, raw);
  const priceData = runPriceExtractionAgent(raw, spec.pincode);
  const updatedOffers =
    raw.offers && raw.offers.length > 0
      ? runBankOfferExtractionAgent({
          rawOffers: raw.offers,
          couponText: priceData.coupon_text,
          couponValueInr: priceData.coupon_value_inr,
          listedPrice: priceData.listed_price,
          productUrl: raw.product_url ?? candidate.product_url,
          spec,
        })
      : candidate.offers;

  const finalPrice = priceData.listed_price ?? candidate.listed_price;
  const priceReadingsAgree =
    priceData.listed_price !== null
      ? priceData.price_readings_agree
      : candidate.listed_price !== null;

  const previousPrice = candidate.listed_price;
  const priceChanged =
    previousPrice !== null &&
    finalPrice !== null &&
    Math.abs(previousPrice - finalPrice) >= 1;

  const calc = runPriceCalculationAgent({
    sellingPrice: finalPrice,
    offers: updatedOffers,
    priceVerified: priceReadingsAgree,
  });

  const notes = [...candidate.verification_notes];
  if (priceChanged && previousPrice !== null && finalPrice !== null) {
    notes.push(
      `Price updated during final verification: ₹${previousPrice.toLocaleString("en-IN")} → ₹${finalPrice.toLocaleString("en-IN")}.`
    );
  } else if (finalPrice !== null && priceReadingsAgree) {
    notes.push("Re-opened product page and confirmed live price, seller, and variant.");
  }

  if (!priceData.in_stock) {
    return {
      ...candidate,
      listed_title: raw.listed_title ?? candidate.listed_title,
      listed_price: finalPrice,
      second_reading_price: priceData.second_reading_price,
      mrp: priceData.mrp ?? candidate.mrp,
      seller: priceData.seller ?? candidate.seller,
      availability: priceData.availability ?? "Out of stock",
      delivery_estimate: priceData.delivery_estimate ?? candidate.delivery_estimate,
      offers: updatedOffers,
      effective_price: calc.effective_price,
      calculation_basis: calc.calculation_basis,
      product_url: isValidHttpUrl(raw.product_url)
        ? raw.product_url
        : candidate.product_url,
      retrieved_at: verifiedAt,
      retrieved_at_ist: verifiedAtIst,
      verification_status: "Out of stock",
      verification_notes: [
        ...notes,
        "Product became out of stock or unavailable during verification.",
      ],
      price_changed_on_verify: priceChanged,
      previous_listed_price: priceChanged ? previousPrice : undefined,
      failure_reason: "Out of stock / unavailable on verification check.",
    };
  }

  let finalStatus = candidate.verification_status;
  if (!match.is_exact_match || !priceReadingsAgree || finalPrice === null) {
    finalStatus = "Unverified";
    if (!priceReadingsAgree) {
      notes.push("Price could not be verified due to conflicting readings.");
    }
    if (match.mismatch_reasons.length > 0) {
      notes.push(...match.mismatch_reasons);
    }
  } else {
    finalStatus = "Verified";
  }

  return {
    ...candidate,
    listed_title: raw.listed_title ?? candidate.listed_title,
    matched_variant: match.matched_variant ?? candidate.matched_variant,
    listed_price: finalPrice,
    second_reading_price:
      parseINRPrice(raw.listed_price_recheck) ?? candidate.second_reading_price,
    mrp: priceData.mrp ?? candidate.mrp,
    discount_pct: priceData.discount_pct ?? candidate.discount_pct,
    seller: priceData.seller ?? candidate.seller,
    availability: priceData.availability ?? candidate.availability,
    delivery_estimate: priceData.delivery_estimate ?? candidate.delivery_estimate,
    offers: updatedOffers,
    effective_price: calc.effective_price,
    calculation_basis: calc.calculation_basis,
    match_confidence: Math.min(candidate.match_confidence, match.match_confidence),
    mismatch_reasons:
      match.mismatch_reasons.length > 0
        ? match.mismatch_reasons
        : candidate.mismatch_reasons,
    product_url: isValidHttpUrl(raw.product_url)
      ? raw.product_url
      : candidate.product_url,
    retrieved_at: verifiedAt,
    retrieved_at_ist: verifiedAtIst,
    verification_status: finalStatus,
    verification_notes: notes,
    price_changed_on_verify: priceChanged,
    previous_listed_price: priceChanged ? previousPrice : undefined,
    failure_reason:
      finalStatus === "Unverified" ? "Price or variant could not be verified." : null,
  };
}
