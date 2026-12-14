# DealSense — AI-Powered Live Gadget Price Comparison Platform

**Tagline:** *Don't just compare prices. Discover what you'll actually pay.*

DealSense searches **Amazon India**, **Flipkart**, **Croma**, and **Reliance Digital** in real time using **TinyFish** live browser automation, confirms the exact gadget variant (RAM, storage, colour, new condition), extracts live prices and bank-offer panels, evaluates your card eligibility, computes deterministic effective invoice prices, and re-verifies shortlisted listings before recommending the best deal.

---

## Architecture

DealSense implements an 8-agent pipeline coordinated by a Central Orchestrator (`src/agents/orchestrator.ts`) with real-time Server-Sent Events (SSE):

1. **Agent 1 — Query Understanding (`src/agents/agent1-query.ts`)**: Parses natural-language queries and structured selectors into a `CanonicalProductSpec`, resolves Indian city pincodes when stated, and triggers clarification for ambiguous queries.
2. **Agent 2 — Live Retailer Search (`src/agents/agent2-search.ts`)**: Uses `@tiny-fish/sdk` (`client.agent.stream`) with Indian proxy routing and stealth browser profiles to open real product pages across Amazon.in, Flipkart, Croma, and Reliance Digital.
3. **Agent 3 — Product Matching (`src/agents/agent3-matching.ts`)**: Verifies brand, model tier, RAM, storage, colour, and new condition; rejects accessories and refurbished/renewed listings.
4. **Agent 4 — Price Extraction & Normalisation (`src/agents/agent4-price.ts`)**: Normalises INR prices, MRP, discount %, seller, availability, and dual-read consistency.
5. **Agent 5 — Bank Offer Extraction & Eligibility (`src/agents/agent5-offers.ts`)**: Classifies every offer as `Eligible`, `Ineligible`, or `Unclear` based on issuing bank, credit/debit card type, EMI rules, minimum order value, and discount caps.
6. **Agent 6 — Deterministic Price Calculation (`src/agents/agent6-calculator.ts`)**: Pure TypeScript arithmetic (`Effective Invoice Price = Selling Price − Eligible Instant Discounts − Eligible Stackable Coupons`). Cashback, no-cost EMI, and exchange offers are kept strictly separate.
7. **Agent 7 — Verification (`src/agents/agent7-verification.ts`)**: Re-opens shortlisted product URLs via TinyFish to re-confirm live price, variant, seller, and availability before final recommendation.
8. **Agent 8 — Recommendation (`src/agents/agent8-recommendation.ts`)**: Recommends only `Verified` results, highlighting effective invoice savings, seller reliability, and delivery trade-offs.

---

## Setup & Configuration

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Required / optional variables:
- `TINYFISH_API_KEY` *(Required for live web automation)*: Obtain from [agent.tinyfish.ai/api-keys](https://agent.tinyfish.ai/api-keys).
- `GEMINI_API_KEY` or `OPENAI_API_KEY` *(Optional)*: Enables LLM structured query understanding via `@google/genai`. When omitted, DealSense uses its deterministic NLP parser.
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` *(Optional)*: Run `supabase/schema.sql` in your Supabase SQL Editor for cloud persistence. When omitted, DealSense persists search history and saved deals locally in `data/dealsense-store.json`.

### 3. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Testing

Run the deterministic multi-agent unit tests:

```bash
npx --yes tsx --test tests/agents.test.ts
```

Run TypeScript check & production build:

```bash
npx tsc --noEmit
npm run build
```
