import {
  getTinyFishClient,
  isTinyFishConfigured,
  runTinyFishExtraction,
  type TinyFishStreamCallbacks,
} from "@/lib/tinyfish";
import { RETAILER_META } from "@/lib/utils";
import type { CanonicalProductSpec, RetailerId } from "@/types/dealsense";
import type { OutputSchema } from "@tiny-fish/sdk";

export interface RawRetailerOfferPayload {
  title?: string | null;
  issuing_bank?: string | null;
  instrument?: string | null;
  benefit_type?: string | null;
  amount_or_percentage?: string | null;
  maximum_discount_inr?: number | string | null;
  minimum_order_value_inr?: number | string | null;
  validity?: string | null;
  conditions?: string | null;
  terms_url?: string | null;
}

export interface RawRetailerExtraction {
  found: boolean;
  blocked?: boolean;
  captcha_detected?: boolean;
  failure_reason?: string | null;
  listed_title?: string | null;
  matched_variant?: string | null;
  selected_ram?: string | null;
  selected_storage?: string | null;
  selected_colour?: string | null;
  condition?: string | null;
  listed_price_primary?: string | number | null;
  listed_price_recheck?: string | number | null;
  mrp?: string | number | null;
  discount_pct?: string | number | null;
  coupon_on_page?: string | null;
  seller?: string | null;
  availability?: string | null;
  in_stock?: boolean | null;
  delivery_estimate?: string | null;
  pincode_applied?: string | null;
  product_url?: string | null;
  image_url?: string | null;
  offers?: RawRetailerOfferPayload[] | null;
}

export interface LiveRetailerSearchOutput {
  retailer: RetailerId;
  ok: boolean;
  is_blocked: boolean;
  failure_reason: string | null;
  streaming_url: string | null;
  run_id: string | null;
  raw: RawRetailerExtraction | null;
  retrieved_at: string;
}

export const RETAILER_EXTRACTION_SCHEMA: OutputSchema = {
  type: "object",
  properties: {
    found: { type: "boolean" },
    blocked: { type: "boolean" },
    captcha_detected: { type: "boolean" },
    failure_reason: { type: "string", nullable: true },
    listed_title: { type: "string", nullable: true },
    matched_variant: { type: "string", nullable: true },
    selected_ram: { type: "string", nullable: true },
    selected_storage: { type: "string", nullable: true },
    selected_colour: { type: "string", nullable: true },
    condition: { type: "string", nullable: true },
    listed_price_primary: { type: "string", nullable: true },
    listed_price_recheck: { type: "string", nullable: true },
    mrp: { type: "string", nullable: true },
    discount_pct: { type: "string", nullable: true },
    coupon_on_page: { type: "string", nullable: true },
    seller: { type: "string", nullable: true },
    availability: { type: "string", nullable: true },
    in_stock: { type: "boolean", nullable: true },
    delivery_estimate: { type: "string", nullable: true },
    pincode_applied: { type: "string", nullable: true },
    product_url: { type: "string", nullable: true },
    image_url: { type: "string", nullable: true },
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
          validity: { type: "string", nullable: true },
          conditions: { type: "string", nullable: true },
          terms_url: { type: "string", nullable: true },
        },
      },
    },
  },
  required: ["found"],
};

function buildRetailerFallbackSearchUrl(
  retailer: RetailerId,
  spec: CanonicalProductSpec
): string {
  const q = encodeURIComponent(spec.search_query_string);
  switch (retailer) {
    case "amazon":
      return `https://www.amazon.in/s?k=${q}`;
    case "flipkart":
      return `https://www.flipkart.com/search?q=${q}`;
    case "croma":
      return `https://www.croma.com/searchB?q=${q}%3Arelevance&text=${q}`;
    case "reliance_digital":
      return `https://www.reliancedigital.in/search?q=${q}:relevance`;
  }
}

function isProductDetailUrl(retailer: RetailerId, url: string): boolean {
  const lower = url.toLowerCase();
  if (
    /case|cover|tempered|glass|charger|cable|adapter|sleeve|screen-guard|apple-care/i.test(
      lower
    )
  ) {
    return false;
  }
  switch (retailer) {
    case "amazon":
      return /\/dp\/|\/gp\/product\//.test(lower);
    case "flipkart":
      return /\/p\/itm/.test(lower);
    case "croma":
      return /\/p\/\d+/.test(lower);
    case "reliance_digital":
      return /\/product\//.test(lower);
  }
}

/**
 * Uses TinyFish Search (`client.search.query`) to locate the direct Product Detail Page
 * URL on the retailer domain so the live browser agent lands directly on the PDP
 * instead of spending steps navigating search grids.
 */
async function discoverDirectPdpUrl(
  retailer: RetailerId,
  spec: CanonicalProductSpec
): Promise<string | null> {
  if (!isTinyFishConfigured()) return null;
  const meta = RETAILER_META[retailer];
  try {
    const client = getTinyFishClient();
    const res = await client.search.query({
      query: `${spec.search_query_string} price`,
      include_domains: meta.domain,
      location: "India",
    });

    const modelTokens = spec.model
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    const candidates = (res.results ?? []).filter((r) => {
      if (!r.url || !isProductDetailUrl(retailer, r.url)) return false;
      const text = `${r.title} ${r.url}`.toLowerCase();
      if (/renewed|refurbished|case|cover|charger|apple care/i.test(text)) {
        return false;
      }
      // Require core model tokens
      return modelTokens.every((t) => text.includes(t));
    });

    if (candidates.length === 0) return null;

    // Prefer candidate matching storage & colour if specified
    const scored = candidates
      .map((c) => {
        const text = `${c.title} ${c.url}`.toLowerCase();
        let score = 0;
        if (
          spec.storage_gb &&
          text.includes(`${spec.storage_gb}`)
        ) {
          score += 5;
        }
        if (spec.colour && text.includes(spec.colour.toLowerCase())) {
          score += 3;
        }
        if (spec.ram_gb && text.includes(`${spec.ram_gb}gb`)) {
          score += 2;
        }
        return { url: c.url, score };
      })
      .sort((a, b) => b.score - a.score);

    return scored[0]?.url ?? null;
  } catch {
    return null;
  }
}

function buildRetailerGoal(
  retailer: RetailerId,
  spec: CanonicalProductSpec,
  landedOnPdp: boolean
): string {
  const meta = RETAILER_META[retailer];
  const variantRequirements = [
    `Brand/Model: ${spec.brand ? `${spec.brand} ` : ""}${spec.model}`,
    spec.processor ? `Processor: ${spec.processor}` : null,
    spec.ram_gb ? `RAM: ${spec.ram_gb} GB` : null,
    spec.storage_label ? `Storage: ${spec.storage_label}` : null,
    spec.colour ? `Colour: ${spec.colour}` : null,
    "Condition: Brand New ONLY (reject Renewed/Refurbished)",
  ]
    .filter(Boolean)
    .join(" | ");

  const navStep = landedOnPdp
    ? "You are landing directly on a candidate Product Detail Page (PDP). Verify it matches the target specification (if a variant pill like storage/colour differs and the exact requested variant swatch is clickable on the page, switch to it; if it is an accessory or wrong model, search on the site for the exact product)."
    : "Dismiss any closeable popup, ignore cases/covers/chargers/renewed items, and click into the exact matching Product Detail Page (PDP).";

  const pincodeLine = spec.pincode
    ? `If a delivery pincode box is readily visible, check pincode "${spec.pincode}".`
    : "Read the displayed delivery estimate and stock status.";

  const bankLine = spec.bank
    ? `Open/expand the Bank Offers or Available Offers section and extract all visible offers, especially any for ${spec.bank} (${spec.card_type ?? "credit/debit"} card) with min spend, max cap, and card type.`
    : "Open/expand Bank Offers or Available Offers and extract all visible bank/card/EMI/coupon offers.";

  return `Inspect ${meta.label} (${meta.domain}) for: ${variantRequirements}

Instructions:
1. If blocked by CAPTCHA or access denied, DO NOT bypass — return { "found": false, "blocked": true, "captcha_detected": true, "failure_reason": "Describe block" }.
2. ${navStep}
3. On the PDP, confirm the selected RAM, storage, and colour.
4. Read the live selling price in INR twice (listed_price_primary and listed_price_recheck), MRP, discount %, any page coupon, seller name, availability, product image URL, and canonical product_url.
5. ${pincodeLine}
6. ${bankLine}
7. Return accurate JSON matching the schema. Never invent missing values.`;
}

/**
 * Agent 2: Live Retailer Search Agent
 * Discovers direct PDP via TinyFish Search when available, then executes
 * TinyFish live browser automation on the actual retailer product page.
 */
export async function runLiveRetailerSearchAgent(params: {
  retailer: RetailerId;
  spec: CanonicalProductSpec;
  callbacks?: TinyFishStreamCallbacks;
}): Promise<LiveRetailerSearchOutput> {
  const directPdp = await discoverDirectPdpUrl(params.retailer, params.spec);
  const startUrl =
    directPdp ?? buildRetailerFallbackSearchUrl(params.retailer, params.spec);

  const goal = buildRetailerGoal(
    params.retailer,
    params.spec,
    Boolean(directPdp)
  );

  const outcome = await runTinyFishExtraction<RawRetailerExtraction>({
    url: startUrl,
    goal,
    outputSchema: RETAILER_EXTRACTION_SCHEMA,
    browserProfile: "stealth",
    useIndiaProxy: true,
    callbacks: params.callbacks,
  });

  const retrievedAt = new Date().toISOString();

  if (!outcome.ok || !outcome.result) {
    return {
      retailer: params.retailer,
      ok: false,
      is_blocked: outcome.is_blocked,
      failure_reason:
        outcome.error_message ??
        `Live extraction failed on ${RETAILER_META[params.retailer].label}`,
      streaming_url: outcome.streaming_url,
      run_id: outcome.run_id,
      raw: null,
      retrieved_at: retrievedAt,
    };
  }

  const raw = outcome.result;
  if (raw.blocked || raw.captcha_detected) {
    return {
      retailer: params.retailer,
      ok: false,
      is_blocked: true,
      failure_reason:
        raw.failure_reason ??
        `${RETAILER_META[params.retailer].label} presented a bot check or CAPTCHA challenge.`,
      streaming_url: outcome.streaming_url,
      run_id: outcome.run_id,
      raw,
      retrieved_at: retrievedAt,
    };
  }

  if (!raw.found) {
    return {
      retailer: params.retailer,
      ok: false,
      is_blocked: false,
      failure_reason:
        raw.failure_reason ??
        `Exact matching listing for ${params.spec.canonical_label} was not found on ${RETAILER_META[params.retailer].label}.`,
      streaming_url: outcome.streaming_url,
      run_id: outcome.run_id,
      raw,
      retrieved_at: retrievedAt,
    };
  }

  if (!raw.product_url && directPdp) {
    raw.product_url = directPdp;
  }

  return {
    retailer: params.retailer,
    ok: true,
    is_blocked: false,
    failure_reason: null,
    streaming_url: outcome.streaming_url,
    run_id: outcome.run_id,
    raw,
    retrieved_at: retrievedAt,
  };
}
