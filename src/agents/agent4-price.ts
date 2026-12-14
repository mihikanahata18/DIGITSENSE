import { parseINRPrice } from "@/lib/utils";
import type { RawRetailerExtraction } from "@/agents/agent2-search";

export interface NormalizedPriceData {
  listed_price: number | null;
  second_reading_price: number | null;
  mrp: number | null;
  discount_pct: number | null;
  price_readings_agree: boolean;
  coupon_text: string | null;
  coupon_value_inr: number | null;
  seller: string | null;
  availability: string | null;
  in_stock: boolean;
  delivery_estimate: string | null;
  pincode_checked: string | null;
  notes: string[];
}

/**
 * Agent 4: Price Extraction & Normalisation Agent
 * Normalises INR values, checks dual-reading consistency, and distinguishes
 * selling price, MRP, discount percentage, and clippable page coupons.
 */
export function runPriceExtractionAgent(
  raw: RawRetailerExtraction,
  requestedPincode: string | null
): NormalizedPriceData {
  const notes: string[] = [];

  const primaryPrice = parseINRPrice(raw.listed_price_primary);
  const recheckPrice = parseINRPrice(raw.listed_price_recheck);
  const listedPrice = primaryPrice ?? recheckPrice;

  let readingsAgree = true;
  if (primaryPrice !== null && recheckPrice !== null) {
    // Allow tiny ₹1 rounding differences, flag anything larger
    if (Math.abs(primaryPrice - recheckPrice) > 1) {
      readingsAgree = false;
      notes.push(
        `Price reading mismatch on page: first read ₹${primaryPrice.toLocaleString("en-IN")} vs recheck ₹${recheckPrice.toLocaleString("en-IN")}.`
      );
    }
  } else if (listedPrice === null) {
    readingsAgree = false;
    notes.push("Selling price could not be extracted from the product page.");
  }

  let mrp = parseINRPrice(raw.mrp);
  if (mrp !== null && listedPrice !== null && mrp < listedPrice) {
    // Sanity guard: MRP cannot be lower than selling price
    mrp = null;
  }

  let discountPct: number | null = null;
  if (typeof raw.discount_pct === "number" && raw.discount_pct > 0 && raw.discount_pct < 95) {
    discountPct = Math.round(raw.discount_pct * 10) / 10;
  } else if (typeof raw.discount_pct === "string") {
    const m = raw.discount_pct.match(/(\d+(?:\.\d+)?)\s*%?/);
    if (m) {
      const val = Number.parseFloat(m[1]);
      if (val > 0 && val < 95) discountPct = val;
    }
  }
  if (discountPct === null && mrp !== null && listedPrice !== null && mrp > listedPrice) {
    discountPct = Math.round(((mrp - listedPrice) / mrp) * 100);
  }

  // Parse optional clippable coupon on the page
  const couponText = raw.coupon_on_page?.trim() || null;
  let couponValueInr: number | null = null;
  if (couponText) {
    const flatMatch = couponText.match(/(?:₹|rs\.?|inr)\s*([\d,]+)/i);
    if (flatMatch) {
      couponValueInr = parseINRPrice(flatMatch[1]);
    } else if (listedPrice !== null) {
      const pctMatch = couponText.match(/(\d+(?:\.\d+)?)\s*%/);
      if (pctMatch) {
        couponValueInr = Math.round((listedPrice * Number(pctMatch[1])) / 100);
      }
    }
  }

  const availText = raw.availability?.trim() || null;
  const lowerAvail = (availText ?? "").toLowerCase();
  const explicitlyOutOfStock =
    raw.in_stock === false ||
    /\b(out of stock|currently unavailable|sold out|notify me|coming soon|unavailable for this pincode|cannot be delivered)\b/i.test(
      lowerAvail
    );

  const inStock =
    !explicitlyOutOfStock &&
    (raw.in_stock === true ||
      /\b(in stock|available|add to cart|buy now|deliver|only \d+ left)\b/i.test(
        lowerAvail
      ) ||
      listedPrice !== null);

  return {
    listed_price: listedPrice,
    second_reading_price: recheckPrice,
    mrp,
    discount_pct: discountPct,
    price_readings_agree: readingsAgree,
    coupon_text: couponText,
    coupon_value_inr: couponValueInr,
    seller: raw.seller?.trim() || null,
    availability:
      availText ?? (inStock ? "In stock" : "Availability could not be confirmed"),
    in_stock: inStock,
    delivery_estimate: raw.delivery_estimate?.trim() || null,
    pincode_checked: raw.pincode_applied?.trim() || requestedPincode || null,
    notes,
  };
}
