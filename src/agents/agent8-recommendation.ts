import { formatINR } from "@/lib/utils";
import type {
  CanonicalProductSpec,
  DealRecommendation,
  RetailerResult,
} from "@/types/dealsense";

function scoreSellerReliability(seller: string | null): number {
  if (!seller) return 0;
  const s = seller.toLowerCase();
  if (
    s.includes("appario") ||
    s.includes("cocoblu") ||
    s.includes("clicktech") ||
    s.includes("retailnet") ||
    s.includes("supercomnet") ||
    s.includes("croma") ||
    s.includes("reliance") ||
    s.includes("apple") ||
    s.includes("samsung") ||
    s.includes("imagin")
  ) {
    return 2;
  }
  return 1;
}

function estimateDeliveryDays(deliveryText: string | null): number {
  if (!deliveryText) return 99;
  const lower = deliveryText.toLowerCase();
  if (lower.includes("today") || lower.includes("same day")) return 0;
  if (lower.includes("tomorrow")) return 1;
  const daysMatch = lower.match(/(\d+)\s*day/);
  if (daysMatch) return Number(daysMatch[1]);
  return 5;
}

/**
 * Agent 8: Recommendation Agent
 * Only `Verified` listings qualify for the primary best-deal recommendation.
 */
export function runRecommendationAgent(
  spec: CanonicalProductSpec,
  results: RetailerResult[]
): DealRecommendation {
  const verifiedInStock = results.filter(
    (r) =>
      r.verification_status === "Verified" &&
      r.effective_price !== null &&
      r.listed_price !== null
  );

  const partialResults = results.filter(
    (r) =>
      r.verification_status === "Partially verified" &&
      r.effective_price !== null
  );

  // Lowest listed price across verified (or partially verified for reference)
  const listedCandidates = [...verifiedInStock, ...partialResults]
    .filter((r) => r.listed_price !== null)
    .sort((a, b) => (a.listed_price ?? Infinity) - (b.listed_price ?? Infinity));
  const lowestListed = listedCandidates[0] ?? null;

  // Delivery ranking among verified results
  const deliveryCandidates = [...verifiedInStock]
    .filter((r) => r.delivery_estimate)
    .sort(
      (a, b) =>
        estimateDeliveryDays(a.delivery_estimate) -
        estimateDeliveryDays(b.delivery_estimate)
    );
  const bestDelivery = deliveryCandidates[0] ?? null;

  if (verifiedInStock.length === 0) {
    const blockedCount = results.filter(
      (r) => r.verification_status === "Blocked"
    ).length;
    const failedCount = results.filter(
      (r) => r.verification_status === "Failed"
    ).length;
    const oosCount = results.filter(
      (r) => r.verification_status === "Out of stock"
    ).length;

    const reasons: string[] = [];
    if (blockedCount > 0)
      reasons.push(`${blockedCount} retailer(s) blocked automated access or presented a CAPTCHA`);
    if (oosCount > 0) reasons.push(`${oosCount} retailer(s) reported out of stock`);
    if (failedCount > 0) reasons.push(`${failedCount} retailer(s) failed extraction`);
    if (partialResults.length > 0)
      reasons.push(
        `${partialResults.length} listing(s) could only be partially verified`
      );

    return {
      has_verified_deal: false,
      headline: "No fully verified deal could be confirmed.",
      recommended_retailer: null,
      recommended_retailer_label: null,
      recommended_effective_price: null,
      recommended_listed_price: null,
      total_instant_savings: 0,
      savings_vs_next_verified: null,
      savings_vs_mrp: null,
      lowest_listed_retailer: lowestListed?.retailer ?? null,
      lowest_listed_price: lowestListed?.listed_price ?? null,
      lowest_effective_retailer: null,
      lowest_effective_price: null,
      best_delivery_retailer: bestDelivery?.retailer ?? null,
      best_delivery_estimate: bestDelivery?.delivery_estimate ?? null,
      within_budget: null,
      budget_delta_inr: null,
      reason:
        reasons.length > 0
          ? `DealSense only recommends listings whose exact variant, live price, and availability pass full verification. Status summary: ${reasons.join("; ")}.`
          : "None of the four retailers returned a fully verified exact-variant listing for this query.",
      seller_reliability_note: "No verified seller confirmed.",
      delivery_tradeoff_note: "Verify delivery availability directly on retailer pages.",
      offer_conditions_note:
        "No verified instant bank discounts could be confirmed.",
      calculation_breakdown: null,
      unverified_disclaimer:
        partialResults.length > 0
          ? `${partialResults.map((p) => p.retailer_label).join(", ")} returned partially verified information — inspect the cards below carefully before purchasing.`
          : null,
    };
  }

  // Sort verified results by effective_price ASC, then seller reliability DESC, then delivery speed ASC
  const ranked = [...verifiedInStock].sort((a, b) => {
    const priceDiff = (a.effective_price ?? Infinity) - (b.effective_price ?? Infinity);
    if (Math.abs(priceDiff) > 50) return priceDiff;
    const sellerDiff =
      scoreSellerReliability(b.seller) - scoreSellerReliability(a.seller);
    if (sellerDiff !== 0) return sellerDiff;
    return (
      estimateDeliveryDays(a.delivery_estimate) -
      estimateDeliveryDays(b.delivery_estimate)
    );
  });

  const best = ranked[0];
  const secondBest = ranked[1] ?? null;

  const bestEffective = best.effective_price!;
  const bestListed = best.listed_price!;
  const instantDiscount =
    (best.calculation_basis?.eligible_instant_discount ?? 0) +
    (best.calculation_basis?.eligible_coupon_deduction ?? 0);

  const savingsVsNext =
    secondBest && secondBest.effective_price !== null
      ? Math.max(0, Math.round((secondBest.effective_price - bestEffective) * 100) / 100)
      : null;

  const savingsVsMrp =
    best.mrp !== null && best.mrp > bestEffective
      ? Math.round((best.mrp - bestEffective) * 100) / 100
      : null;

  const withinBudget =
    spec.budget_inr !== null ? bestEffective <= spec.budget_inr : null;
  const budgetDelta =
    spec.budget_inr !== null
      ? Math.round((spec.budget_inr - bestEffective) * 100) / 100
      : null;

  const reasonParts: string[] = [
    `${best.retailer_label} offers the lowest verified effective invoice price at ${formatINR(bestEffective)}`,
  ];
  if (instantDiscount > 0) {
    reasonParts.push(
      `after applying ${formatINR(instantDiscount)} in eligible instant savings off the ${formatINR(bestListed)} listed price`
    );
  }
  if (savingsVsNext !== null && savingsVsNext > 0 && secondBest) {
    reasonParts.push(
      `saving ${formatINR(savingsVsNext)} compared with ${secondBest.retailer_label} (${formatINR(secondBest.effective_price)})`
    );
  }

  const appliedOffers = best.offers.filter((o) =>
    best.calculation_basis?.applied_offer_ids.includes(o.id)
  );

  const offerNote =
    appliedOffers.length > 0
      ? appliedOffers
          .map((o) => `${o.provider}: ${o.eligibility_reason}`)
          .join(" | ")
      : spec.bank
        ? `No eligible instant discount found for ${spec.bank} ${spec.card_type ?? ""} card on ${best.retailer_label}.`.trim()
        : "No bank card specified; comparison uses verified selling prices and store-wide coupons only.";

  const sellerNote = best.seller
    ? `Sold by "${best.seller}" on ${best.retailer_label} (${scoreSellerReliability(best.seller) >= 2 ? "Recognised authorised / flagship retailer seller" : "Third-party marketplace seller — verify seller rating on checkout"}).`
    : `Direct listing on ${best.retailer_label}; seller name was not explicitly displayed on the product page.`;

  const deliveryNote = best.delivery_estimate
    ? `${best.delivery_estimate}${best.pincode_checked ? ` for pincode ${best.pincode_checked}` : ""}.`
    : "Delivery timeline was not shown on the product page; check pincode availability at checkout.";

  return {
    has_verified_deal: true,
    headline: "Your best deal, found.",
    recommended_retailer: best.retailer,
    recommended_retailer_label: best.retailer_label,
    recommended_effective_price: bestEffective,
    recommended_listed_price: bestListed,
    total_instant_savings: instantDiscount,
    savings_vs_next_verified: savingsVsNext,
    savings_vs_mrp: savingsVsMrp,
    lowest_listed_retailer: lowestListed?.retailer ?? best.retailer,
    lowest_listed_price: lowestListed?.listed_price ?? bestListed,
    lowest_effective_retailer: best.retailer,
    lowest_effective_price: bestEffective,
    best_delivery_retailer: bestDelivery?.retailer ?? best.retailer,
    best_delivery_estimate: bestDelivery?.delivery_estimate ?? best.delivery_estimate,
    within_budget: withinBudget,
    budget_delta_inr: budgetDelta,
    reason: `${reasonParts.join(", ")}.`,
    seller_reliability_note: sellerNote,
    delivery_tradeoff_note: deliveryNote,
    offer_conditions_note: offerNote,
    calculation_breakdown: best.calculation_basis,
    unverified_disclaimer:
      partialResults.length > 0
        ? `Note: ${partialResults.map((p) => p.retailer_label).join(", ")} could only be partially verified and was excluded from the primary recommendation.`
        : null,
  };
}
