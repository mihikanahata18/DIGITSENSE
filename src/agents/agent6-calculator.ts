import type {
  BankOffer,
  CalculationBasis,
  CalculationStep,
} from "@/types/dealsense";

/**
 * Agent 6: Deterministic Price Calculation Agent
 * Pure deterministic arithmetic module (never uses an LLM for math).
 *
 * Formula:
 *   Effective Invoice Price = Selling Price - Eligible Instant Discounts - Eligible Stackable Coupons
 *
 * Strictly enforces:
 * - Mutual exclusivity of bank instant discounts (applies only the single best eligible bank discount)
 * - Minimum order values and maximum discount caps (already verified by Agent 5)
 * - Cashback, No-Cost EMI, Exchange, and Bundles are NEVER silently subtracted
 */
export function runPriceCalculationAgent(params: {
  sellingPrice: number | null;
  offers: BankOffer[];
  priceVerified: boolean;
}): {
  effective_price: number | null;
  calculation_basis: CalculationBasis;
} {
  const { sellingPrice, offers, priceVerified } = params;

  const separateCashbackInr = offers
    .filter(
      (o) =>
        o.benefit_type === "cashback" &&
        o.eligibility_status === "Eligible" &&
        o.computed_deduction_inr > 0
    )
    .reduce((max, o) => Math.max(max, o.computed_deduction_inr), 0);

  const hasNoCostEmi = offers.some(
    (o) =>
      o.benefit_type === "no_cost_emi" &&
      o.eligibility_status === "Eligible"
  );

  const hasExchangeOffer = offers.some((o) => o.benefit_type === "exchange");

  const bundleNotes = offers
    .filter((o) => o.benefit_type === "bundle")
    .map((o) => o.provider);

  if (sellingPrice === null || !priceVerified) {
    return {
      effective_price: null,
      calculation_basis: {
        original_selling_price: sellingPrice,
        eligible_instant_discount: 0,
        eligible_coupon_deduction: 0,
        final_effective_invoice_price: null,
        applied_offer_ids: [],
        separate_cashback_inr: separateCashbackInr,
        has_no_cost_emi: hasNoCostEmi,
        has_exchange_offer: hasExchangeOffer,
        bundle_notes: bundleNotes,
        steps: [],
        assumptions: [
          sellingPrice === null
            ? "Selling price could not be extracted."
            : "Selling price could not be consistently verified; effective price withheld.",
        ],
      },
    };
  }

  // Bank instant discounts are mutually exclusive on Indian e-commerce checkouts:
  // pick the single highest verified Eligible instant_discount.
  const eligibleInstantOffers = offers
    .filter(
      (o) =>
        o.benefit_type === "instant_discount" &&
        o.eligibility_status === "Eligible" &&
        o.computed_deduction_inr > 0
    )
    .sort((a, b) => b.computed_deduction_inr - a.computed_deduction_inr);

  const bestBankOffer = eligibleInstantOffers[0] ?? null;
  const eligibleInstantDiscount = bestBankOffer
    ? Math.min(bestBankOffer.computed_deduction_inr, sellingPrice)
    : 0;

  // Stackable store-wide coupons (non-bank page coupons)
  const eligibleStackableCoupons = offers
    .filter(
      (o) =>
        o.benefit_type === "coupon" &&
        o.stackable &&
        o.eligibility_status === "Eligible" &&
        o.computed_deduction_inr > 0
    )
    .sort((a, b) => b.computed_deduction_inr - a.computed_deduction_inr);

  const bestCoupon = eligibleStackableCoupons[0] ?? null;
  const remainingAfterBank = Math.max(0, sellingPrice - eligibleInstantDiscount);
  const eligibleCouponDeduction = bestCoupon
    ? Math.min(bestCoupon.computed_deduction_inr, remainingAfterBank)
    : 0;

  const finalEffectiveInvoicePrice = Math.max(
    0,
    Math.round((sellingPrice - eligibleInstantDiscount - eligibleCouponDeduction) * 100) / 100
  );

  const appliedOfferIds: string[] = [];
  const steps: CalculationStep[] = [
    {
      label: "Listed selling price",
      amount_inr: sellingPrice,
      operation: "base",
    },
  ];
  const assumptions: string[] = [];

  if (bestBankOffer && eligibleInstantDiscount > 0) {
    appliedOfferIds.push(bestBankOffer.id);
    steps.push({
      label: `Eligible instant discount (${bestBankOffer.issuing_bank ?? bestBankOffer.provider})`,
      amount_inr: eligibleInstantDiscount,
      operation: "subtract",
      detail: bestBankOffer.eligibility_reason,
    });
    if (eligibleInstantOffers.length > 1) {
      assumptions.push(
        `Multiple eligible bank discounts found; applied only the highest (${bestBankOffer.provider}) as bank card discounts are mutually exclusive.`
      );
    }
  } else {
    assumptions.push(
      "No eligible instant bank discount applied to invoice price."
    );
  }

  if (bestCoupon && eligibleCouponDeduction > 0) {
    appliedOfferIds.push(bestCoupon.id);
    steps.push({
      label: `Page coupon (${bestCoupon.provider})`,
      amount_inr: eligibleCouponDeduction,
      operation: "subtract",
      detail: bestCoupon.eligibility_reason,
    });
  }

  if (separateCashbackInr > 0) {
    assumptions.push(
      `Eligible post-purchase cashback (up to ₹${separateCashbackInr.toLocaleString("en-IN")}) is displayed separately and NOT subtracted from the invoice price.`
    );
  }
  if (hasNoCostEmi) {
    assumptions.push(
      "No-Cost EMI interest savings are kept separate and do not lower the invoice price."
    );
  }
  if (hasExchangeOffer) {
    assumptions.push(
      "Exchange/trade-in bonuses are excluded from effective invoice price."
    );
  }

  return {
    effective_price: finalEffectiveInvoicePrice,
    calculation_basis: {
      original_selling_price: sellingPrice,
      eligible_instant_discount: eligibleInstantDiscount,
      eligible_coupon_deduction: eligibleCouponDeduction,
      final_effective_invoice_price: finalEffectiveInvoicePrice,
      applied_offer_ids: appliedOfferIds,
      separate_cashback_inr: separateCashbackInr,
      has_no_cost_emi: hasNoCostEmi,
      has_exchange_offer: hasExchangeOffer,
      bundle_notes: bundleNotes,
      steps,
      assumptions,
    },
  };
}
