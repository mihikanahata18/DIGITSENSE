import assert from "node:assert/strict";
import test from "node:test";
import { runQueryUnderstandingAgent } from "@/agents/agent1-query";
import { runProductMatchingAgent } from "@/agents/agent3-matching";
import { runPriceExtractionAgent } from "@/agents/agent4-price";
import { runBankOfferExtractionAgent } from "@/agents/agent5-offers";
import { runPriceCalculationAgent } from "@/agents/agent6-calculator";
import { runRecommendationAgent } from "@/agents/agent8-recommendation";
import type { CanonicalProductSpec, RetailerResult } from "@/types/dealsense";

test("Agent 1 parses natural-language iPhone query with city pincode & bank card", async () => {
  const spec = await runQueryUnderstandingAgent({
    query:
      "Compare iPhone 16 128GB black across all websites with HDFC credit card offers in Vellore",
  });

  assert.equal(spec.brand, "Apple");
  assert.match(spec.model, /iPhone 16/i);
  assert.equal(spec.storage_gb, 128);
  assert.equal(spec.colour, "Black");
  assert.equal(spec.pincode, "632014");
  assert.equal(spec.pincode_inferred_city, "Vellore");
  assert.equal(spec.bank, "HDFC");
  assert.equal(spec.card_type, "credit");
  assert.equal(spec.needs_clarification, false);
});

test("Agent 1 flags ambiguous query missing storage capacity", async () => {
  const spec = await runQueryUnderstandingAgent({
    query: "Samsung Galaxy S25",
  });
  assert.equal(spec.needs_clarification, true);
  assert.ok(spec.clarification_questions.some((q) => q.field === "storage"));
});

test("Agent 3 rejects accessories, refurbished items, and tier/storage mismatches", async () => {
  const spec = await runQueryUnderstandingAgent({
    query: "iPhone 16 128GB Black",
    storage: "128 GB",
    colour: "Black",
  });

  const caseMatch = runProductMatchingAgent(spec, {
    found: true,
    listed_title: "Spigen MagSafe Back Cover Case for iPhone 16 (Black)",
  });
  assert.equal(caseMatch.is_exact_match, false);
  assert.equal(caseMatch.rejected_as_accessory_or_used, true);

  const proMatch = runProductMatchingAgent(spec, {
    found: true,
    listed_title: "Apple iPhone 16 Pro (128 GB) - Black Titanium",
    selected_storage: "128 GB",
    selected_colour: "Black Titanium",
  });
  assert.equal(proMatch.is_exact_match, false);

  const wrongStorage = runProductMatchingAgent(spec, {
    found: true,
    listed_title: "Apple iPhone 16 (256 GB) - Black",
    selected_storage: "256 GB",
    selected_colour: "Black",
  });
  assert.equal(wrongStorage.is_exact_match, false);

  const exactMatch = runProductMatchingAgent(spec, {
    found: true,
    listed_title: "Apple iPhone 16 (128 GB) - Black",
    selected_storage: "128 GB",
    selected_colour: "Black",
  });
  assert.equal(exactMatch.is_exact_match, true);
  assert.ok(exactMatch.match_confidence >= 90);
});

test("Agent 4 detects conflicting price readings and parses INR correctly", () => {
  const conflict = runPriceExtractionAgent(
    {
      found: true,
      listed_price_primary: "₹74,900",
      listed_price_recheck: "₹79,900",
      mrp: "₹79,900",
      in_stock: true,
    },
    "632014"
  );
  assert.equal(conflict.price_readings_agree, false);

  const clean = runPriceExtractionAgent(
    {
      found: true,
      listed_price_primary: "₹74,900.00",
      listed_price_recheck: "₹74,900",
      mrp: "₹79,900",
      in_stock: true,
    },
    "632014"
  );
  assert.equal(clean.price_readings_agree, true);
  assert.equal(clean.listed_price, 74900);
  assert.equal(clean.mrp, 79900);
});

test("Agent 5 & Agent 6 enforce bank card eligibility, caps, mutual exclusivity, and separate cashback", async () => {
  const spec = await runQueryUnderstandingAgent({
    query: "Samsung Galaxy S25 12GB 256GB Navy",
    ram: "12 GB",
    storage: "256 GB",
    colour: "Navy",
    bank: "HDFC",
    card_type: "credit",
  });

  const offers = runBankOfferExtractionAgent({
    rawOffers: [
      {
        title: "Flat ₹5,000 Instant Discount on HDFC Bank Credit Card",
        issuing_bank: "HDFC",
        instrument: "Credit Card",
        benefit_type: "instant_discount",
        amount_or_percentage: "₹5,000",
        minimum_order_value_inr: "50000",
        maximum_discount_inr: "5000",
      },
      {
        title: "10% Instant Discount up to ₹4,000 on HDFC Credit Card",
        issuing_bank: "HDFC",
        instrument: "Credit Card",
        benefit_type: "instant_discount",
        amount_or_percentage: "10% up to ₹4,000",
        maximum_discount_inr: "4000",
      },
      {
        title: "Flat ₹6,000 Instant Discount on ICICI Credit Card",
        issuing_bank: "ICICI",
        instrument: "Credit Card",
        benefit_type: "instant_discount",
        amount_or_percentage: "₹6,000",
      },
      {
        title: "Flat ₹3,000 Instant Discount on HDFC Debit Card",
        issuing_bank: "HDFC",
        instrument: "Debit Card",
        benefit_type: "instant_discount",
        amount_or_percentage: "₹3,000",
      },
      {
        title: "5% Cashback on HDFC Credit Card",
        issuing_bank: "HDFC",
        instrument: "Credit Card",
        benefit_type: "cashback",
        amount_or_percentage: "5%",
        maximum_discount_inr: "2500",
      },
    ],
    couponText: null,
    couponValueInr: null,
    listedPrice: 79999,
    productUrl: "https://www.amazon.in/dp/EXAMPLE",
    spec,
  });

  // ICICI & HDFC Debit must be Ineligible
  const icici = offers.find((o) => o.issuing_bank === "ICICI");
  const hdfcDebit = offers.find(
    (o) => o.issuing_bank === "HDFC" && o.instrument === "Debit Card"
  );
  assert.equal(icici?.eligibility_status, "Ineligible");
  assert.equal(hdfcDebit?.eligibility_status, "Ineligible");

  const calc = runPriceCalculationAgent({
    sellingPrice: 79999,
    offers,
    priceVerified: true,
  });

  // Must pick highest single mutually-exclusive instant discount (₹5,000), NOT ₹5,000 + ₹4,000, and NOT subtract ₹2,500 cashback!
  assert.equal(calc.calculation_basis.eligible_instant_discount, 5000);
  assert.equal(calc.effective_price, 74999);
  assert.equal(calc.calculation_basis.separate_cashback_inr, 2500);
});

test("Agent 8 never recommends Unverified or Partially verified deals as primary winner", () => {
  const spec = {
    raw_query: "iPhone 16 128GB",
    brand: "Apple",
    model: "iPhone 16",
    category: "smartphone",
    ram_gb: null,
    storage_gb: 128,
    storage_label: "128 GB",
    colour: null,
    processor: null,
    screen_size: null,
    condition: "new",
    pincode: "632014",
    pincode_inferred_city: null,
    bank: "HDFC",
    card_type: "credit",
    budget_inr: null,
    needs_clarification: false,
    clarification_questions: [],
    ambiguity_reasons: [],
    canonical_label: "Apple iPhone 16 · 128 GB",
    search_query_string: "Apple iPhone 16 128GB",
  } satisfies CanonicalProductSpec;

  const partialCheaper: RetailerResult = {
    retailer: "flipkart",
    retailer_label: "Flipkart",
    listed_title: "Apple iPhone 16 128 GB",
    matched_variant: "128 GB",
    listed_price: 69999,
    second_reading_price: 69999,
    mrp: 79900,
    discount_pct: 12,
    seller: "SuperComNet",
    availability: "In stock",
    delivery_estimate: "Tomorrow",
    pincode_checked: "632014",
    offers: [],
    effective_price: 69999,
    calculation_basis: null,
    match_confidence: 95,
    mismatch_reasons: [],
    product_url: "https://www.flipkart.com/example",
    image_url: null,
    retrieved_at: new Date().toISOString(),
    retrieved_at_ist: "14 Dec 2026 IST",
    verification_status: "Partially verified",
    verification_notes: [],
    price_changed_on_verify: false,
    failure_reason: null,
  };

  const verifiedResult: RetailerResult = {
    ...partialCheaper,
    retailer: "amazon",
    retailer_label: "Amazon India",
    listed_price: 72900,
    effective_price: 72900,
    verification_status: "Verified",
  };

  const rec = runRecommendationAgent(spec, [partialCheaper, verifiedResult]);
  assert.equal(rec.has_verified_deal, true);
  assert.equal(rec.recommended_retailer, "amazon");
  assert.equal(rec.recommended_effective_price, 72900);
});
