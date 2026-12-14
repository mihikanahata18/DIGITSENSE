import { generateId, parseINRPrice } from "@/lib/utils";
import type {
  BankOffer,
  BenefitType,
  CanonicalProductSpec,
  EligibilityStatus,
} from "@/types/dealsense";
import type { RawRetailerOfferPayload } from "@/agents/agent2-search";

const BANK_ALIASES: Array<{ canonical: string; patterns: RegExp[] }> = [
  { canonical: "HDFC", patterns: [/\bhdfc\b/i] },
  { canonical: "ICICI", patterns: [/\bicici\b/i] },
  { canonical: "SBI", patterns: [/\bsbi\b/i, /\bstate bank\b/i] },
  { canonical: "Axis", patterns: [/\baxis\b/i] },
  { canonical: "Kotak", patterns: [/\bkotak\b/i] },
  { canonical: "OneCard", patterns: [/\bone\s*card\b/i] },
  { canonical: "IDFC First", patterns: [/\bidfc\b/i] },
  { canonical: "Yes Bank", patterns: [/\byes\s*bank\b/i] },
  { canonical: "HSBC", patterns: [/\bhsbc\b/i] },
  { canonical: "RBL", patterns: [/\brbl\b/i] },
  { canonical: "IndusInd", patterns: [/\bindusind\b/i] },
  { canonical: "Federal", patterns: [/\bfederal\b/i] },
  { canonical: "AU Bank", patterns: [/\bau\s*(?:small\s*finance\s*)?bank\b/i] },
  { canonical: "Amex", patterns: [/\bamex\b/i, /\bamerican\s*express\b/i] },
];

function detectBank(text: string): string | null {
  for (const entry of BANK_ALIASES) {
    if (entry.patterns.some((p) => p.test(text))) {
      return entry.canonical;
    }
  }
  return null;
}

function detectBenefitType(rawType: string | null | undefined, fullText: string): BenefitType {
  const combined = `${rawType ?? ""} ${fullText}`.toLowerCase();
  if (/\bno[\s-]*cost\s*emi\b|\bncemi\b|\bemi\s*interest\b/i.test(combined)) {
    return "no_cost_emi";
  }
  if (/\bexchange\b|\btrade[\s-]*in\b|\bbump\s*up\b/i.test(combined)) {
    return "exchange";
  }
  if (/\bcashback\b|\breward\s*points?\b|\bsupercoins?\b|\bamazon\s*pay\s*balance\b/i.test(combined)) {
    return "cashback";
  }
  if (/\binstant\s*discount\b|\bflat\s*(?:₹|rs\.?|inr)?\s*[\d,]+\s*off\b|\binstant\s*bank\s*discount\b|\bbank\s*discount\b/i.test(combined)) {
    return "instant_discount";
  }
  if (/\bcoupon\b|\bvoucher\b|\bpromo\s*code\b/i.test(combined)) {
    return "coupon";
  }
  if (/\bbundle\b|\bfree\b|\bcombo\b/i.test(combined)) {
    return "bundle";
  }
  if (rawType?.toLowerCase().includes("instant")) return "instant_discount";
  return "other";
}

function detectInstrument(rawInstrument: string | null | undefined, fullText: string): string {
  const combined = `${rawInstrument ?? ""} ${fullText}`.toLowerCase();
  const hasCredit = /\bcredit\b|\bcc\b/i.test(combined);
  const hasDebit = /\bdebit\b|\bdc\b/i.test(combined);
  const hasEmiOnly = /\bemi\s*(?:only|txn|transaction)\b|\bon\s*emi\b/i.test(combined);
  const hasFullSwipe = /\bfull\s*swipe\b|\bnon[\s-]*emi\b/i.test(combined);

  if (hasCredit && hasDebit) return "Credit & Debit Card";
  if (hasCredit && hasEmiOnly && !hasFullSwipe) return "Credit Card EMI Only";
  if (hasCredit) return "Credit Card";
  if (hasDebit && hasEmiOnly && !hasFullSwipe) return "Debit Card EMI Only";
  if (hasDebit) return "Debit Card";
  if (/\bupi\b/i.test(combined)) return "UPI";
  if (/\bnet\s*banking\b/i.test(combined)) return "Net Banking";
  if (/\bemi\b/i.test(combined)) return "EMI";
  return rawInstrument?.trim() || "Unspecified";
}

function parseOfferDiscountValues(text: string): {
  flatInr: number | null;
  pct: number | null;
  maxCap: number | null;
  minOrder: number | null;
} {
  let flatInr: number | null = null;
  let pct: number | null = null;
  let maxCap: number | null = null;
  let minOrder: number | null = null;

  const capMatch = text.match(
    /(?:up\s*to|max(?:imum)?(?:\s*discount)?(?:\s*of)?)\s*(?:₹|rs\.?|inr)?\s*([\d,]+)/i
  );
  if (capMatch) {
    maxCap = parseINRPrice(capMatch[1]);
  }

  const minMatch = text.match(
    /(?:min(?:imum)?\s*(?:purchase|order|txn|transaction|cart|spend)(?:\s*(?:value|amount|of))?|orders?\s*above|on\s*orders?\s*above)\s*(?:₹|rs\.?|inr)?\s*([\d,]+)/i
  );
  if (minMatch) {
    minOrder = parseINRPrice(minMatch[1]);
  }

  const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) {
    const val = Number.parseFloat(pctMatch[1]);
    if (val > 0 && val <= 80) pct = val;
  }

  // Flat discount e.g. "Flat ₹5,000 Instant Discount" or "Save ₹3000"
  const flatMatch = text.match(
    /(?:flat|instant\s*discount\s*(?:of)?|save|get)\s*(?:₹|rs\.?|inr)\s*([\d,]+)/i
  );
  if (flatMatch) {
    flatInr = parseINRPrice(flatMatch[1]);
  } else if (!pct) {
    // Fallback: look for ₹X off
    const offMatch = text.match(/(?:₹|rs\.?|inr)\s*([\d,]+)\s*(?:off|discount)/i);
    if (offMatch) {
      flatInr = parseINRPrice(offMatch[1]);
    }
  }

  return { flatInr, pct, maxCap, minOrder };
}

function isLikelyExpired(validityText: string | null | undefined): boolean {
  if (!validityText) return false;
  const lower = validityText.toLowerCase();
  if (lower.includes("expired") || lower.includes("ended")) return true;
  // Check explicit ISO or human dates if parseable
  const dateMatch = validityText.match(
    /\b(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+20\d{2})\b/i
  );
  if (dateMatch) {
    const parsed = new Date(dateMatch[1]);
    if (!Number.isNaN(parsed.getTime())) {
      // End of that day in IST
      const endOfDay = parsed.getTime() + 24 * 60 * 60 * 1000;
      if (Date.now() > endOfDay) return true;
    }
  }
  return false;
}

/**
 * Agent 5: Bank Offer Extraction & Eligibility Agent
 * Normalises all extracted offers and strictly classifies each as Eligible, Ineligible, or Unclear.
 */
export function runBankOfferExtractionAgent(params: {
  rawOffers: RawRetailerOfferPayload[] | null | undefined;
  couponText: string | null;
  couponValueInr: number | null;
  listedPrice: number | null;
  productUrl: string | null;
  spec: CanonicalProductSpec;
}): BankOffer[] {
  const results: BankOffer[] = [];
  const rawList = Array.isArray(params.rawOffers) ? params.rawOffers : [];

  // Add explicit clippable page coupon if present and not already duplicated in rawOffers
  if (params.couponText) {
    const alreadyInList = rawList.some((o) =>
      (o.title ?? "").toLowerCase().includes(params.couponText!.toLowerCase())
    );
    if (!alreadyInList) {
      rawList.unshift({
        title: `Page Coupon: ${params.couponText}`,
        issuing_bank: null,
        instrument: "Page Coupon",
        benefit_type: "coupon",
        amount_or_percentage: params.couponValueInr
          ? `₹${params.couponValueInr.toLocaleString("en-IN")}`
          : params.couponText,
        conditions: "Requires clipping/applying coupon on the product page before checkout.",
      });
    }
  }

  for (const rawOffer of rawList) {
    const title = (rawOffer.title ?? "").trim();
    const conditions = (rawOffer.conditions ?? "").trim();
    const combined = `${title} ${rawOffer.amount_or_percentage ?? ""} ${conditions}`;
    if (!combined.trim()) continue;

    const issuingBank =
      (rawOffer.issuing_bank?.trim() || null) ?? detectBank(combined);
    const benefitType = detectBenefitType(rawOffer.benefit_type, combined);
    const instrument = detectInstrument(rawOffer.instrument, combined);
    const parsed = parseOfferDiscountValues(combined);

    const maxDiscount =
      parseINRPrice(rawOffer.maximum_discount_inr) ?? parsed.maxCap;
    const minOrder =
      parseINRPrice(rawOffer.minimum_order_value_inr) ?? parsed.minOrder;
    const validity = rawOffer.validity?.trim() || "Not specified on page";

    // Determine exact eligibility against user's declared bank, card_type, and listed_price
    let eligibilityStatus: EligibilityStatus = "Unclear";
    let eligibilityReason = "";
    let computedDeduction = 0;

    if (isLikelyExpired(validity)) {
      eligibilityStatus = "Ineligible";
      eligibilityReason = `Offer appears expired (${validity}).`;
    } else if (
      minOrder !== null &&
      params.listedPrice !== null &&
      params.listedPrice < minOrder
    ) {
      eligibilityStatus = "Ineligible";
      eligibilityReason = `Selling price ₹${params.listedPrice.toLocaleString("en-IN")} is below minimum spend ₹${minOrder.toLocaleString("en-IN")}.`;
    } else if (benefitType === "coupon" && !issuingBank) {
      // Store-wide clippable coupon without bank restriction
      if (params.couponValueInr || parsed.flatInr || (parsed.pct && params.listedPrice)) {
        let val =
          parsed.flatInr ??
          (parsed.pct && params.listedPrice
            ? Math.round((params.listedPrice * parsed.pct) / 100)
            : 0);
        if (maxDiscount !== null && val > maxDiscount) val = maxDiscount;
        computedDeduction = val;
        eligibilityStatus = val > 0 ? "Eligible" : "Unclear";
        eligibilityReason =
          val > 0
            ? "Product-page coupon applicable without specific bank card requirement."
            : "Coupon value could not be deterministically parsed.";
      } else {
        eligibilityStatus = "Unclear";
        eligibilityReason = "Coupon terms or discount value could not be verified.";
      }
    } else if (benefitType === "exchange" || benefitType === "bundle") {
      eligibilityStatus = "Unclear";
      eligibilityReason =
        benefitType === "exchange"
          ? "Exchange bonus depends on trade-in device valuation; kept separate from invoice price."
          : "Bundle/freebie promotion does not reduce the upfront invoice price.";
    } else if (!params.spec.bank) {
      // User did not declare a bank
      eligibilityStatus = "Unclear";
      eligibilityReason = issuingBank
        ? `Requires ${issuingBank} ${instrument}. Select your bank & card to verify eligibility.`
        : "Select your bank & card type to check offer eligibility.";
    } else {
      // User declared a bank (and possibly card_type)
      const userBankLower = params.spec.bank.toLowerCase();
      const offerBankLower = (issuingBank ?? "").toLowerCase();

      if (offerBankLower && !offerBankLower.includes(userBankLower) && !userBankLower.includes(offerBankLower)) {
        eligibilityStatus = "Ineligible";
        eligibilityReason = `Restricted to ${issuingBank} (you selected ${params.spec.bank}).`;
      } else if (!offerBankLower) {
        eligibilityStatus = "Unclear";
        eligibilityReason = "Issuing bank could not be clearly confirmed from offer text.";
      } else {
        // Bank matches! Now check card type (Credit vs Debit) & EMI restriction
        const instLower = instrument.toLowerCase();
        const userCard = params.spec.card_type;

        if (userCard === "credit" && instLower.includes("debit") && !instLower.includes("credit")) {
          eligibilityStatus = "Ineligible";
          eligibilityReason = `Restricted to ${issuingBank} Debit Card (you selected Credit Card).`;
        } else if (userCard === "debit" && instLower.includes("credit") && !instLower.includes("debit")) {
          eligibilityStatus = "Ineligible";
          eligibilityReason = `Restricted to ${issuingBank} Credit Card (you selected Debit Card).`;
        } else if (!userCard && (instLower.includes("credit") !== instLower.includes("debit"))) {
          eligibilityStatus = "Unclear";
          eligibilityReason = `Offer specifies ${instrument}; confirm whether your ${params.spec.bank} card is Credit or Debit.`;
        } else if (instLower.includes("emi only")) {
          eligibilityStatus = "Unclear";
          eligibilityReason = `${issuingBank} offer applies only to EMI transactions; not deducted from outright invoice price.`;
        } else if (/co[\s-]*brand|amazon\s*pay\s*icici|flipkart\s*axis|tata\s*neu/i.test(combined) &&
          !userBankLower.includes("amazon") &&
          !userBankLower.includes("flipkart") &&
          benefitType === "cashback"
        ) {
          eligibilityStatus = "Unclear";
          eligibilityReason = `Requires specific co-branded card (${title}); kept separate as cashback.`;
        } else {
          // Card matches bank and card type!
          if (benefitType === "instant_discount") {
            let val = parsed.flatInr ?? 0;
            if (!val && parsed.pct && params.listedPrice) {
              val = Math.round((params.listedPrice * parsed.pct) / 100);
            }
            if (maxDiscount !== null && val > maxDiscount) {
              val = maxDiscount;
            }
            if (val > 0) {
              eligibilityStatus = "Eligible";
              computedDeduction = val;
              eligibilityReason = `Matches ${params.spec.bank} ${userCard ?? ""} card${minOrder ? ` & meets ₹${minOrder.toLocaleString("en-IN")} minimum order` : ""}.`.trim();
            } else {
              eligibilityStatus = "Unclear";
              eligibilityReason = "Instant discount amount could not be reliably parsed from offer text.";
            }
          } else if (benefitType === "cashback") {
            eligibilityStatus = "Eligible";
            let val = parsed.flatInr ?? 0;
            if (!val && parsed.pct && params.listedPrice) {
              val = Math.round((params.listedPrice * parsed.pct) / 100);
            }
            if (maxDiscount !== null && val > maxDiscount) val = maxDiscount;
            computedDeduction = val; // Note: Agent 6 keeps cashback separate and does NOT subtract from invoice price
            eligibilityReason = `Eligible ${issuingBank} cashback benefit (credited post-purchase; NOT subtracted from invoice price).`;
          } else if (benefitType === "no_cost_emi") {
            eligibilityStatus = "Eligible";
            eligibilityReason = `Eligible ${issuingBank} No-Cost EMI option (reduces interest cost, not invoice price).`;
          } else {
            eligibilityStatus = "Unclear";
            eligibilityReason = "Offer benefit type requires manual terms verification.";
          }
        }
      }
    }

    const amountDisplay =
      rawOffer.amount_or_percentage?.trim() ||
      (parsed.flatInr
        ? `₹${parsed.flatInr.toLocaleString("en-IN")}`
        : parsed.pct
          ? `${parsed.pct}%${maxDiscount ? ` (up to ₹${maxDiscount.toLocaleString("en-IN")})` : ""}`
          : title);

    results.push({
      id: generateId("offer"),
      provider: title || `${issuingBank ?? "Retailer"} Offer`,
      issuing_bank: issuingBank,
      instrument,
      benefit_type: benefitType,
      amount_or_percentage: amountDisplay,
      parsed_flat_inr: parsed.flatInr,
      parsed_pct: parsed.pct,
      maximum_discount: maxDiscount,
      minimum_order_value: minOrder,
      validity,
      conditions: conditions || title || "See retailer terms & conditions.",
      source_url: rawOffer.terms_url?.trim() || params.productUrl,
      eligibility_status: eligibilityStatus,
      eligibility_reason: eligibilityReason,
      computed_deduction_inr: computedDeduction,
      stackable: benefitType === "coupon" && !issuingBank,
    });
  }

  return results;
}
