import { getLlmMode } from "@/lib/llm";
import {
  getHistoricalPricesForLabel,
  isSupabaseConfigured,
  saveSearchRun,
} from "@/lib/store";
import { isTinyFishConfigured } from "@/lib/tinyfish";
import {
  formatIST,
  generateId,
  isValidHttpUrl,
  RETAILER_IDS,
  RETAILER_META,
} from "@/lib/utils";
import type {
  AgentStreamEvent,
  CanonicalProductSpec,
  RetailerId,
  RetailerResult,
  SearchInput,
  SearchResponse,
  VerificationStatus,
} from "@/types/dealsense";
import { runQueryUnderstandingAgent } from "@/agents/agent1-query";
import { runLiveRetailerSearchAgent } from "@/agents/agent2-search";
import { runProductMatchingAgent } from "@/agents/agent3-matching";
import { runPriceExtractionAgent } from "@/agents/agent4-price";
import { runBankOfferExtractionAgent } from "@/agents/agent5-offers";
import { runPriceCalculationAgent } from "@/agents/agent6-calculator";
import { runVerificationAgentForRetailer } from "@/agents/agent7-verification";
import { runRecommendationAgent } from "@/agents/agent8-recommendation";

export type StreamEmitter = (event: AgentStreamEvent) => void;

function buildFailedRetailerResult(params: {
  retailer: RetailerId;
  status: "Blocked" | "Failed";
  failureReason: string;
  retrievedAt: string;
  streamingUrl?: string | null;
}): RetailerResult {
  return {
    retailer: params.retailer,
    retailer_label: RETAILER_META[params.retailer].label,
    listed_title: null,
    matched_variant: null,
    listed_price: null,
    second_reading_price: null,
    mrp: null,
    discount_pct: null,
    seller: null,
    availability: null,
    delivery_estimate: null,
    pincode_checked: null,
    offers: [],
    effective_price: null,
    calculation_basis: null,
    match_confidence: 0,
    mismatch_reasons: [],
    product_url: null,
    image_url: null,
    retrieved_at: params.retrievedAt,
    retrieved_at_ist: formatIST(params.retrievedAt),
    verification_status: params.status,
    verification_notes: [params.failureReason],
    price_changed_on_verify: false,
    failure_reason: params.failureReason,
    streaming_url: params.streamingUrl ?? null,
  };
}

/**
 * Central Orchestrator:
 * Coordinates Agents 1 → 8 with real-time SSE observability, bounded parallelism,
 * honest failure reporting, deterministic pricing, and shortlisted re-verification.
 */
export async function executeDealSensePipeline(
  input: SearchInput,
  emit?: StreamEmitter
): Promise<
  | { kind: "clarification"; spec: CanonicalProductSpec }
  | { kind: "result"; data: SearchResponse }
> {
  const startedAtMs = Date.now();
  const safeEmit = (ev: AgentStreamEvent) => {
    try {
      emit?.(ev);
    } catch {
      // ignore closed stream listener errors
    }
  };

  // 1. Agent 1: Query Understanding
  safeEmit({
    type: "stage",
    stage: "understanding_query",
    message: "Understanding product specifications and payment eligibility criteria...",
    timestamp_ist: formatIST(),
  });

  const spec = await runQueryUnderstandingAgent(input);

  if (spec.needs_clarification) {
    safeEmit({
      type: "clarification",
      spec,
      timestamp_ist: formatIST(),
    });
    return { kind: "clarification", spec };
  }

  safeEmit({
    type: "spec_ready",
    spec,
    timestamp_ist: formatIST(),
  });

  // 2. Agent 2 + 3 + 4 + 5 + 6 across all 4 retailers in parallel
  safeEmit({
    type: "stage",
    stage: "searching_retailers",
    message:
      "Launching TinyFish live browser agents across Amazon, Flipkart, Croma, and Reliance Digital...",
    timestamp_ist: formatIST(),
  });

  const initialResults = await Promise.all(
    RETAILER_IDS.map(async (retailer): Promise<RetailerResult> => {
      const meta = RETAILER_META[retailer];
      safeEmit({
        type: "retailer_status",
        retailer,
        state: "searching",
        message: `Searching ${meta.label} for ${spec.canonical_label}...`,
        timestamp_ist: formatIST(),
      });

      const searchOutcome = await runLiveRetailerSearchAgent({
        retailer,
        spec,
        callbacks: {
          onStreamingUrl: (streamingUrl) => {
            safeEmit({
              type: "retailer_status",
              retailer,
              state: "searching",
              message: `Live browser session active on ${meta.label}`,
              streaming_url: streamingUrl,
              timestamp_ist: formatIST(),
            });
          },
          onProgress: (purpose) => {
            safeEmit({
              type: "retailer_status",
              retailer,
              state: "extracting",
              message: purpose,
              timestamp_ist: formatIST(),
            });
          },
        },
      });

      if (!searchOutcome.ok || !searchOutcome.raw) {
        const status: "Blocked" | "Failed" = searchOutcome.is_blocked
          ? "Blocked"
          : "Failed";
        const failedCard = buildFailedRetailerResult({
          retailer,
          status,
          failureReason:
            searchOutcome.failure_reason ??
            `Extraction failed on ${meta.label}.`,
          retrievedAt: searchOutcome.retrieved_at,
          streamingUrl: searchOutcome.streaming_url,
        });
        safeEmit({
          type: "retailer_status",
          retailer,
          state: searchOutcome.is_blocked ? "blocked" : "failed",
          message: failedCard.failure_reason!,
          streaming_url: searchOutcome.streaming_url,
          timestamp_ist: formatIST(),
        });
        safeEmit({
          type: "retailer_result",
          retailer,
          result: failedCard,
          timestamp_ist: formatIST(),
        });
        return failedCard;
      }

      // Agent 3: Product Matching
      const match = runProductMatchingAgent(spec, searchOutcome.raw);

      // Agent 4: Price Extraction & Normalisation
      const priceData = runPriceExtractionAgent(searchOutcome.raw, spec.pincode);

      const productUrl = isValidHttpUrl(searchOutcome.raw.product_url)
        ? searchOutcome.raw.product_url
        : null;
      const imageUrl = isValidHttpUrl(searchOutcome.raw.image_url)
        ? searchOutcome.raw.image_url
        : null;

      // Agent 5: Bank Offer Extraction & Eligibility
      const offers = runBankOfferExtractionAgent({
        rawOffers: searchOutcome.raw.offers,
        couponText: priceData.coupon_text,
        couponValueInr: priceData.coupon_value_inr,
        listedPrice: priceData.listed_price,
        productUrl,
        spec,
      });

      // Agent 6: Deterministic Price Calculation
      const calc = runPriceCalculationAgent({
        sellingPrice: priceData.listed_price,
        offers,
        priceVerified: priceData.price_readings_agree,
      });

      let verificationStatus: VerificationStatus = "Partially verified";
      const verificationNotes: string[] = [...priceData.notes];

      if (match.rejected_as_accessory_or_used) {
        verificationStatus = "Unverified";
        verificationNotes.push(...match.mismatch_reasons);
      } else if (!priceData.in_stock) {
        verificationStatus = "Out of stock";
        verificationNotes.push(
          `Product is currently unavailable (${priceData.availability}).`
        );
      } else if (!match.is_exact_match) {
        verificationStatus = "Unverified";
        verificationNotes.push(...match.mismatch_reasons);
      } else if (!priceData.price_readings_agree || priceData.listed_price === null) {
        verificationStatus = "Unverified";
        verificationNotes.push("Price could not be verified.");
      } else if (!productUrl) {
        verificationStatus = "Partially verified";
        verificationNotes.push(
          "Direct product page URL was not returned; cannot complete independent re-verification."
        );
      } else {
        verificationStatus = "Partially verified";
        verificationNotes.push(
          "Initial extraction complete; pending second-pass verification."
        );
      }

      const card: RetailerResult = {
        retailer,
        retailer_label: meta.label,
        listed_title: searchOutcome.raw.listed_title?.trim() || null,
        matched_variant: match.matched_variant,
        listed_price: priceData.listed_price,
        second_reading_price: priceData.second_reading_price,
        mrp: priceData.mrp,
        discount_pct: priceData.discount_pct,
        seller: priceData.seller,
        availability: priceData.availability,
        delivery_estimate: priceData.delivery_estimate,
        pincode_checked: priceData.pincode_checked,
        offers,
        effective_price: calc.effective_price,
        calculation_basis: calc.calculation_basis,
        match_confidence: match.match_confidence,
        mismatch_reasons: match.mismatch_reasons,
        product_url: productUrl,
        image_url: imageUrl,
        retrieved_at: searchOutcome.retrieved_at,
        retrieved_at_ist: formatIST(searchOutcome.retrieved_at),
        verification_status: verificationStatus,
        verification_notes: verificationNotes,
        price_changed_on_verify: false,
        failure_reason:
          verificationStatus === "Out of stock"
            ? "Product is out of stock on this retailer."
            : verificationStatus === "Unverified"
              ? match.mismatch_reasons[0] || "Price or variant could not be verified."
              : null,
        streaming_url: searchOutcome.streaming_url,
      };

      safeEmit({
        type: "retailer_status",
        retailer,
        state: "completed",
        message: card.listed_price
          ? `Extracted ${meta.label}: ₹${card.listed_price.toLocaleString("en-IN")}`
          : `Completed ${meta.label} check`,
        streaming_url: searchOutcome.streaming_url,
        timestamp_ist: formatIST(),
      });
      safeEmit({
        type: "retailer_result",
        retailer,
        result: card,
        timestamp_ist: formatIST(),
      });

      return card;
    })
  );

  safeEmit({
    type: "stage",
    stage: "matching_variants",
    message: "Variant matching, bank-offer eligibility, and deterministic pricing complete.",
    timestamp_ist: formatIST(),
  });

  // 3. Agent 7: Shortlist & Re-verify top candidates via TinyFish
  const verifyTopN = Math.max(
    1,
    Math.min(4, Number(process.env.DEALSENSE_VERIFY_TOP_N || "2"))
  );

  const shortlist = initialResults
    .filter(
      (r) =>
        r.verification_status === "Partially verified" &&
        r.effective_price !== null &&
        isValidHttpUrl(r.product_url)
    )
    .sort((a, b) => (a.effective_price ?? Infinity) - (b.effective_price ?? Infinity))
    .slice(0, verifyTopN);

  const finalResultsMap = new Map<RetailerId, RetailerResult>();
  for (const r of initialResults) {
    finalResultsMap.set(r.retailer, r);
  }

  const shortlistedIds = shortlist.map((s) => s.retailer);

  if (shortlist.length > 0) {
    safeEmit({
      type: "stage",
      stage: "verifying_shortlisted",
      message: `Re-opening ${shortlist.map((s) => s.retailer_label).join(" & ")} product pages to double-check live prices and variants...`,
      timestamp_ist: formatIST(),
    });

    const verifiedCards = await Promise.all(
      shortlist.map(async (candidate) => {
        safeEmit({
          type: "retailer_status",
          retailer: candidate.retailer,
          state: "verifying",
          message: `Re-verifying live price & variant on ${candidate.retailer_label}...`,
          streaming_url: candidate.streaming_url,
          timestamp_ist: formatIST(),
        });

        const verified = await runVerificationAgentForRetailer({
          candidate,
          spec,
          onProgress: (msg) => {
            safeEmit({
              type: "retailer_status",
              retailer: candidate.retailer,
              state: "verifying",
              message: msg,
              streaming_url: candidate.streaming_url,
              timestamp_ist: formatIST(),
            });
          },
        });

        safeEmit({
          type: "retailer_status",
          retailer: candidate.retailer,
          state: "completed",
          message: `Verification status: ${verified.verification_status}`,
          streaming_url: candidate.streaming_url,
          timestamp_ist: formatIST(),
        });
        safeEmit({
          type: "retailer_result",
          retailer: candidate.retailer,
          result: verified,
          timestamp_ist: formatIST(),
        });

        return verified;
      })
    );

    for (const v of verifiedCards) {
      finalResultsMap.set(v.retailer, v);
    }
  }

  const finalResults = RETAILER_IDS.map((id) => finalResultsMap.get(id)!);

  // 4. Agent 8: Recommendation Agent
  safeEmit({
    type: "stage",
    stage: "generating_recommendation",
    message: "Synthesizing verified best-deal recommendation and calculation breakdown...",
    timestamp_ist: formatIST(),
  });

  const recommendation = runRecommendationAgent(spec, finalResults);
  const historicalPrices = await getHistoricalPricesForLabel(spec.canonical_label);

  const createdAt = new Date().toISOString();
  const response: SearchResponse = {
    search_id: generateId("ds"),
    spec,
    results: finalResults,
    recommendation,
    historical_prices: historicalPrices,
    created_at: createdAt,
    created_at_ist: formatIST(createdAt),
    pipeline_metadata: {
      tinyfish_configured: isTinyFishConfigured(),
      llm_mode: getLlmMode(),
      storage_mode: isSupabaseConfigured() ? "supabase" : "local_json",
      duration_ms: Date.now() - startedAtMs,
      verified_count: finalResults.filter(
        (r) => r.verification_status === "Verified"
      ).length,
      shortlisted_reverified: shortlistedIds,
    },
  };

  await saveSearchRun(response);

  safeEmit({
    type: "final_result",
    data: response,
    timestamp_ist: formatIST(),
  });

  return { kind: "result", data: response };
}
