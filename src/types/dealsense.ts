export type RetailerId = "amazon" | "flipkart" | "croma" | "reliance_digital";

export type VerificationStatus =
  | "Verified"
  | "Partially verified"
  | "Unverified"
  | "Out of stock"
  | "Blocked"
  | "Failed";

export type EligibilityStatus = "Eligible" | "Ineligible" | "Unclear";

export type BenefitType =
  | "instant_discount"
  | "cashback"
  | "no_cost_emi"
  | "exchange"
  | "coupon"
  | "bundle"
  | "other";

export type CardType = "credit" | "debit";

export interface BankOffer {
  id: string;
  provider: string;
  issuing_bank: string | null;
  instrument: string; // e.g., "Credit Card", "Debit Card", "EMI", "UPI", "Any"
  benefit_type: BenefitType;
  amount_or_percentage: string;
  parsed_flat_inr: number | null;
  parsed_pct: number | null;
  maximum_discount: number | null;
  minimum_order_value: number | null;
  validity: string;
  conditions: string;
  source_url: string | null;
  eligibility_status: EligibilityStatus;
  eligibility_reason: string;
  computed_deduction_inr: number;
  stackable: boolean;
}

export interface CalculationStep {
  label: string;
  amount_inr: number;
  operation: "base" | "subtract" | "note";
  detail?: string;
}

export interface CalculationBasis {
  original_selling_price: number | null;
  eligible_instant_discount: number;
  eligible_coupon_deduction: number;
  final_effective_invoice_price: number | null;
  applied_offer_ids: string[];
  separate_cashback_inr: number;
  has_no_cost_emi: boolean;
  has_exchange_offer: boolean;
  bundle_notes: string[];
  steps: CalculationStep[];
  assumptions: string[];
}

export interface RetailerResult {
  retailer: RetailerId;
  retailer_label: string;
  listed_title: string | null;
  matched_variant: string | null;
  listed_price: number | null;
  second_reading_price: number | null;
  mrp: number | null;
  discount_pct: number | null;
  seller: string | null;
  availability: string | null;
  delivery_estimate: string | null;
  pincode_checked: string | null;
  offers: BankOffer[];
  effective_price: number | null;
  calculation_basis: CalculationBasis | null;
  match_confidence: number; // 0-100
  mismatch_reasons: string[];
  product_url: string | null;
  image_url: string | null;
  retrieved_at: string;
  retrieved_at_ist: string;
  verification_status: VerificationStatus;
  verification_notes: string[];
  price_changed_on_verify: boolean;
  previous_listed_price?: number | null;
  failure_reason: string | null;
  streaming_url?: string | null;
}

export interface ClarificationQuestion {
  field: "model" | "ram" | "storage" | "colour";
  question: string;
  options: string[];
}

export interface CanonicalProductSpec {
  raw_query: string;
  brand: string | null;
  model: string;
  category: "smartphone" | "laptop" | "tablet" | "audio" | "other";
  ram_gb: number | null;
  storage_gb: number | null;
  storage_label: string | null;
  colour: string | null;
  processor: string | null;
  screen_size: string | null;
  condition: "new";
  pincode: string | null;
  pincode_inferred_city: string | null;
  bank: string | null;
  card_type: CardType | null;
  budget_inr: number | null;
  needs_clarification: boolean;
  clarification_questions: ClarificationQuestion[];
  ambiguity_reasons: string[];
  canonical_label: string;
  search_query_string: string;
}

export interface SearchInput {
  query: string;
  ram?: string;
  storage?: string;
  colour?: string;
  pincode?: string;
  bank?: string;
  card_type?: CardType | "";
  budget?: number | null;
  skip_clarification?: boolean;
}

export interface DealRecommendation {
  has_verified_deal: boolean;
  headline: string;
  recommended_retailer: RetailerId | null;
  recommended_retailer_label: string | null;
  recommended_effective_price: number | null;
  recommended_listed_price: number | null;
  total_instant_savings: number;
  savings_vs_next_verified: number | null;
  savings_vs_mrp: number | null;
  lowest_listed_retailer: RetailerId | null;
  lowest_listed_price: number | null;
  lowest_effective_retailer: RetailerId | null;
  lowest_effective_price: number | null;
  best_delivery_retailer: RetailerId | null;
  best_delivery_estimate: string | null;
  within_budget: boolean | null;
  budget_delta_inr: number | null;
  reason: string;
  seller_reliability_note: string;
  delivery_tradeoff_note: string;
  offer_conditions_note: string;
  calculation_breakdown: CalculationBasis | null;
  unverified_disclaimer: string | null;
}

export interface HistoricalPricePoint {
  recorded_at: string;
  recorded_at_ist: string;
  retailer: RetailerId;
  listed_price: number | null;
  effective_price: number | null;
  verification_status: VerificationStatus;
}

export interface SearchPipelineMetadata {
  tinyfish_configured: boolean;
  llm_mode: "gemini" | "openai" | "deterministic_nlp";
  storage_mode: "supabase" | "local_json";
  duration_ms: number;
  verified_count: number;
  shortlisted_reverified: RetailerId[];
}

export interface SearchResponse {
  search_id: string;
  spec: CanonicalProductSpec;
  results: RetailerResult[];
  recommendation: DealRecommendation;
  historical_prices: HistoricalPricePoint[];
  created_at: string;
  created_at_ist: string;
  pipeline_metadata: SearchPipelineMetadata;
}

export interface SavedProductRecord {
  id: string;
  canonical_label: string;
  spec: CanonicalProductSpec;
  best_retailer: RetailerId | null;
  best_effective_price: number | null;
  best_product_url: string | null;
  last_search_run_id: string | null;
  last_retrieved_at_ist: string;
  created_at: string;
}

export interface SearchHistoryEntry {
  id: string;
  raw_query: string;
  canonical_label: string;
  spec: CanonicalProductSpec;
  results: RetailerResult[];
  recommendation: DealRecommendation;
  created_at: string;
  created_at_ist: string;
}

export type PipelineStage =
  | "understanding_query"
  | "searching_retailers"
  | "matching_variants"
  | "extracting_prices"
  | "checking_bank_offers"
  | "calculating_prices"
  | "verifying_shortlisted"
  | "generating_recommendation"
  | "completed"
  | "clarification_required"
  | "error";

export type RetailerLiveState =
  | "queued"
  | "searching"
  | "extracting"
  | "verifying"
  | "completed"
  | "blocked"
  | "failed";

export type AgentStreamEvent =
  | {
      type: "stage";
      stage: PipelineStage;
      message: string;
      timestamp_ist: string;
    }
  | {
      type: "spec_ready";
      spec: CanonicalProductSpec;
      timestamp_ist: string;
    }
  | {
      type: "clarification";
      spec: CanonicalProductSpec;
      timestamp_ist: string;
    }
  | {
      type: "retailer_status";
      retailer: RetailerId;
      state: RetailerLiveState;
      message: string;
      streaming_url?: string | null;
      timestamp_ist: string;
    }
  | {
      type: "retailer_result";
      retailer: RetailerId;
      result: RetailerResult;
      timestamp_ist: string;
    }
  | {
      type: "final_result";
      data: SearchResponse;
      timestamp_ist: string;
    }
  | {
      type: "error";
      message: string;
      timestamp_ist: string;
    };
