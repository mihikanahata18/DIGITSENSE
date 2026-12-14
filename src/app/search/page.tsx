"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  HelpCircle,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { SearchComposer } from "@/components/SearchComposer";
import {
  AgentActivityPanel,
  type RetailerActivityItem,
} from "@/components/AgentActivityPanel";
import { BestDealBanner } from "@/components/BestDealBanner";
import { RetailerCard } from "@/components/RetailerCard";
import { BankOffersPanel } from "@/components/BankOffersPanel";
import { PriceInsights } from "@/components/PriceInsights";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RETAILER_IDS, RETAILER_META } from "@/lib/utils";
import type {
  AgentStreamEvent,
  CanonicalProductSpec,
  PipelineStage,
  RetailerId,
  RetailerResult,
  SearchInput,
  SearchResponse,
} from "@/types/dealsense";

function createInitialRetailerActivity(): Record<
  RetailerId,
  RetailerActivityItem
> {
  return {
    amazon: { state: "queued", message: "Queued for Amazon India search" },
    flipkart: { state: "queued", message: "Queued for Flipkart search" },
    croma: { state: "queued", message: "Queued for Croma search" },
    reliance_digital: {
      state: "queued",
      message: "Queued for Reliance Digital search",
    },
  };
}

function SearchDashboardInner() {
  const searchParams = useSearchParams();
  const hasAutoStartedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const initialInput: Partial<SearchInput> = {
    query: searchParams.get("q") ?? "",
    ram: searchParams.get("ram") ?? "",
    storage: searchParams.get("storage") ?? "",
    colour: searchParams.get("colour") ?? "",
    pincode: searchParams.get("pincode") ?? "",
    bank: searchParams.get("bank") ?? "",
    card_type: (searchParams.get("card_type") as "credit" | "debit" | "") ?? "",
    budget: searchParams.get("budget") ? Number(searchParams.get("budget")) : null,
  };

  const [lastInput, setLastInput] = useState<SearchInput | null>(
    initialInput.query ? (initialInput as SearchInput) : null
  );
  const [isRunning, setIsRunning] = useState(false);
  const [stage, setStage] = useState<PipelineStage>("understanding_query");
  const [stageMessage, setStageMessage] = useState("");
  const [retailerActivity, setRetailerActivity] = useState<
    Record<RetailerId, RetailerActivityItem>
  >(createInitialRetailerActivity);
  const [liveSpec, setLiveSpec] = useState<CanonicalProductSpec | null>(null);
  const [clarificationSpec, setClarificationSpec] =
    useState<CanonicalProductSpec | null>(null);
  const [clarificationSelections, setClarificationSelections] = useState<
    Record<string, string>
  >({});
  const [partialResults, setPartialResults] = useState<
    Partial<Record<RetailerId, RetailerResult>>
  >({});
  const [finalData, setFinalData] = useState<SearchResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const runLiveSearch = useCallback(async (input: SearchInput) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLastInput(input);
    setIsRunning(true);
    setErrorMsg(null);
    setClarificationSpec(null);
    setClarificationSelections({});
    setFinalData(null);
    setPartialResults({});
    setLiveSpec(null);
    setIsSaved(false);
    setStage("understanding_query");
    setStageMessage("Initializing multi-agent comparison pipeline...");
    setRetailerActivity(createInitialRetailerActivity());

    try {
      const res = await fetch("/api/search/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const errJson = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          errJson?.error ?? `Search request failed (${res.status})`
        );
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          const lines = chunk.split("\n");
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const rawJson = line.slice(6).trim();
            if (!rawJson) continue;
            try {
              const event = JSON.parse(rawJson) as AgentStreamEvent;
              if (event.type === "stage") {
                setStage(event.stage);
                setStageMessage(event.message);
              } else if (event.type === "spec_ready") {
                setLiveSpec(event.spec);
              } else if (event.type === "clarification") {
                setClarificationSpec(event.spec);
                setStage("clarification_required");
                setStageMessage(
                  "Clarification needed to guarantee an exact variant comparison."
                );
                setIsRunning(false);
              } else if (event.type === "retailer_status") {
                setRetailerActivity((prev) => ({
                  ...prev,
                  [event.retailer]: {
                    state: event.state,
                    message: event.message,
                    streamingUrl:
                      event.streaming_url ?? prev[event.retailer]?.streamingUrl,
                    updatedAtIst: event.timestamp_ist,
                  },
                }));
              } else if (event.type === "retailer_result") {
                setPartialResults((prev) => ({
                  ...prev,
                  [event.retailer]: event.result,
                }));
              } else if (event.type === "final_result") {
                setFinalData(event.data);
                setLiveSpec(event.data.spec);
                setStage("completed");
                setStageMessage(
                  `Completed in ${(event.data.pipeline_metadata.duration_ms / 1000).toFixed(1)}s — ${event.data.pipeline_metadata.verified_count} verified retailer(s).`
                );
                setIsRunning(false);
              } else if (event.type === "error") {
                setErrorMsg(event.message);
                setStage("error");
                setIsRunning(false);
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") return;
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to run live comparison."
      );
      setIsRunning(false);
    }
  }, []);

  useEffect(() => {
    const auto = searchParams.get("autostart") === "1";
    const q = searchParams.get("q");
    if (auto && q && !hasAutoStartedRef.current) {
      hasAutoStartedRef.current = true;
      runLiveSearch({
        query: q,
        ram: searchParams.get("ram") ?? undefined,
        storage: searchParams.get("storage") ?? undefined,
        colour: searchParams.get("colour") ?? undefined,
        pincode: searchParams.get("pincode") ?? undefined,
        bank: searchParams.get("bank") ?? undefined,
        card_type:
          (searchParams.get("card_type") as "credit" | "debit" | "") ??
          undefined,
        budget: searchParams.get("budget")
          ? Number(searchParams.get("budget"))
          : null,
      });
    }
  }, [searchParams, runLiveSearch]);

  const handleApplyClarifications = (skip = false) => {
    if (!lastInput || !clarificationSpec) return;
    const nextInput: SearchInput = {
      ...lastInput,
      ram: clarificationSelections.ram || lastInput.ram,
      storage: clarificationSelections.storage || lastInput.storage,
      colour: clarificationSelections.colour || lastInput.colour,
      query: clarificationSelections.model
        ? `${clarificationSelections.model}`
        : lastInput.query,
      skip_clarification: skip || Object.keys(clarificationSelections).length > 0,
    };
    runLiveSearch(nextInput);
  };

  const handleSaveDeal = async () => {
    if (!finalData) return;
    setIsSaving(true);
    try {
      const winner = finalData.recommendation.recommended_retailer
        ? finalData.results.find(
            (r) => r.retailer === finalData.recommendation.recommended_retailer
          )
        : null;
      const res = await fetch("/api/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          canonical_label: finalData.spec.canonical_label,
          spec: finalData.spec,
          best_retailer: finalData.recommendation.recommended_retailer,
          best_effective_price:
            finalData.recommendation.recommended_effective_price,
          best_product_url: winner?.product_url ?? null,
          last_search_run_id: finalData.search_id,
          last_retrieved_at_ist: finalData.created_at_ist,
        }),
      });
      if (res.ok) {
        setIsSaved(true);
        showToast("Deal saved to Saved & History.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const displayedResults: RetailerResult[] = finalData
    ? finalData.results
    : RETAILER_IDS.map((id) => partialResults[id]).filter(
        (x): x is RetailerResult => Boolean(x)
      );

  const showDashboard =
    isRunning || Boolean(finalData) || displayedResults.length > 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-[#159B72]/30 bg-white px-4 py-3 text-sm font-medium text-[#172033] shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-[#159B72]" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Search Form Header */}
      <section>
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#172033]">
              Live Price Comparison
            </h1>
            <p className="text-sm text-[#788397]">
              Enter a gadget model or natural-language query. Optional specs
              ensure exact variant &amp; bank-card matching.
            </p>
          </div>
          {finalData && lastInput && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => runLiveSearch({ ...lastInput, skip_clarification: true })}
              disabled={isRunning}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Re-verify Live</span>
            </Button>
          )}
        </div>

        <SearchComposer
          initialValues={initialInput}
          onSubmit={(input) => runLiveSearch(input)}
          isLoading={isRunning}
          compact
        />
      </section>

      {/* Canonical Parsed Spec Pill Strip */}
      {liveSpec && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E8EBF1] bg-white px-4 py-3 text-xs">
          <span className="font-semibold text-[#172033] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#625BEE]" />
            Canonical Target:
          </span>
          <Badge variant="accent">{liveSpec.canonical_label}</Badge>
          {liveSpec.pincode && (
            <Badge variant="default">
              Pincode: {liveSpec.pincode}
              {liveSpec.pincode_inferred_city
                ? ` (${liveSpec.pincode_inferred_city})`
                : ""}
            </Badge>
          )}
          {liveSpec.bank && (
            <Badge variant="default">
              Card: {liveSpec.bank} {liveSpec.card_type ?? ""}
            </Badge>
          )}
          {liveSpec.budget_inr && (
            <Badge variant="default">
              Budget: ₹{liveSpec.budget_inr.toLocaleString("en-IN")}
            </Badge>
          )}
        </div>
      )}

      {/* Ambiguity Clarification Panel (Agent 1) */}
      {clarificationSpec && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-[#625BEE]/30 bg-white p-6 shadow-[0_8px_30px_rgb(98,91,238,0.08)]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#625BEE]/10 text-[#625BEE]">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-[#172033]">
                Clarify exact gadget variant before live search
              </h2>
              <p className="mt-1 text-sm text-[#788397]">
                {clarificationSpec.ambiguity_reasons.join(" ")}
              </p>

              <div className="mt-4 space-y-4">
                {clarificationSpec.clarification_questions.map((q) => (
                  <div key={q.field}>
                    <p className="text-xs font-semibold text-[#172033] mb-2">
                      {q.question}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {q.options.map((opt) => {
                        const selected = clarificationSelections[q.field] === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setClarificationSelections((prev) => ({
                                ...prev,
                                [q.field]: opt,
                              }))
                            }
                            className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-all cursor-pointer ${
                              selected
                                ? "border-[#625BEE] bg-[#625BEE] text-white shadow-xs"
                                : "border-[#E8EBF1] bg-[#F8F9FC] text-[#172033] hover:border-[#625BEE]/40"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <Button onClick={() => handleApplyClarifications(false)}>
                  Confirm Variant & Search Live
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleApplyClarifications(true)}
                >
                  Continue with query as typed
                </Button>
              </div>
            </div>
          </div>
        </motion.section>
      )}

      {/* Error State */}
      {errorMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
          <div>
            <p className="font-semibold">Live comparison interrupted</p>
            <p className="mt-0.5 text-xs">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Real-Time Agent Activity Panel */}
      {showDashboard && (
        <AgentActivityPanel
          currentStage={stage}
          stageMessage={stageMessage}
          retailers={retailerActivity}
          isRunning={isRunning}
        />
      )}

      {/* Best Deal Recommendation */}
      {finalData && (
        <BestDealBanner
          data={finalData}
          onSaveDeal={handleSaveDeal}
          isSaved={isSaved}
          isSaving={isSaving}
        />
      )}

      {/* 4-Retailer Live Comparison Cards */}
      {showDashboard && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight text-[#172033]">
              Retailer Comparison (4 Live Sources)
            </h2>
            {finalData && (
              <span className="flex items-center gap-1.5 text-xs text-[#788397]">
                <Clock className="h-3.5 w-3.5" />
                Verified at {finalData.created_at_ist}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {RETAILER_IDS.map((id) => {
              const cardResult = finalData
                ? finalData.results.find((r) => r.retailer === id)
                : partialResults[id];

              if (!cardResult) {
                return (
                  <div
                    key={id}
                    className="rounded-2xl border border-[#E8EBF1] bg-white p-5 space-y-4 animate-pulse"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-xl bg-[#F1F4FA]" />
                        <div className="h-4 w-24 rounded bg-[#F1F4FA]" />
                      </div>
                      <div className="h-5 w-20 rounded-full bg-[#F1F4FA]" />
                    </div>
                    <div className="h-16 rounded-xl bg-[#F8F9FC]" />
                    <div className="h-24 rounded-xl bg-[#F8F9FC]" />
                    <div className="space-y-2">
                      <div className="h-3 w-full rounded bg-[#F1F4FA]" />
                      <div className="h-3 w-3/4 rounded bg-[#F1F4FA]" />
                    </div>
                    <p className="text-[11px] text-[#788397]">
                      Waiting for {RETAILER_META[id].label} live extraction...
                    </p>
                  </div>
                );
              }

              const isWinner =
                Boolean(finalData?.recommendation.has_verified_deal) &&
                finalData?.recommendation.recommended_retailer === id;

              return (
                <RetailerCard
                  key={id}
                  result={cardResult}
                  isWinner={isWinner}
                  category={liveSpec?.category ?? "smartphone"}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* Bank Offers Panel & Price Insights */}
      {finalData && (
        <>
          <BankOffersPanel results={finalData.results} spec={finalData.spec} />
          <PriceInsights
            results={finalData.results}
            spec={finalData.spec}
            historicalPrices={finalData.historical_prices}
          />
        </>
      )}

      {/* Empty State when arriving on /search directly */}
      {!showDashboard && !clarificationSpec && !errorMsg && (
        <div className="rounded-2xl border border-dashed border-[#E8EBF1] bg-white p-12 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[#625BEE]" />
          <h2 className="mt-3 text-lg font-semibold text-[#172033]">
            Ready to verify live gadget prices
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#788397]">
            Search any smartphone or laptop above to launch TinyFish live browser
            agents across Amazon India, Flipkart, Croma, and Reliance Digital.
          </p>
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[#788397]">
          Loading DealSense Comparison Studio...
        </div>
      }
    >
      <SearchDashboardInner />
    </Suspense>
  );
}
