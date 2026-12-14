"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Bell,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RetailerLogo } from "@/components/RetailerLogo";
import { formatINR, isValidHttpUrl } from "@/lib/utils";
import type { SearchResponse } from "@/types/dealsense";

interface BestDealBannerProps {
  data: SearchResponse;
  onSaveDeal: () => Promise<void>;
  isSaved: boolean;
  isSaving: boolean;
}

export function BestDealBanner({
  data,
  onSaveDeal,
  isSaved,
  isSaving,
}: BestDealBannerProps) {
  const { recommendation, spec, results } = data;
  const [monitorStatus, setMonitorStatus] = useState<
    "idle" | "creating" | "created" | "error"
  >("idle");
  const [monitorMsg, setMonitorMsg] = useState<string | null>(null);

  const recommendedResult = recommendation.recommended_retailer
    ? results.find((r) => r.retailer === recommendation.recommended_retailer)
    : null;

  const handleCreateMonitor = async () => {
    if (!recommendedResult?.product_url) return;
    setMonitorStatus("creating");
    setMonitorMsg(null);
    try {
      const res = await fetch("/api/monitor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: recommendedResult.product_url,
          productName: spec.canonical_label,
          retailerLabel: recommendedResult.retailer_label,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        monitor_id?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setMonitorStatus("error");
        setMonitorMsg(json.error ?? "Unable to create TinyMonitor alert.");
      } else {
        setMonitorStatus("created");
        setMonitorMsg(`Price watch active (Monitor ID: ${json.monitor_id})`);
      }
    } catch {
      setMonitorStatus("error");
      setMonitorMsg("Network error creating TinyMonitor alert.");
    }
  };

  if (!recommendation.has_verified_deal || !recommendedResult) {
    return (
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="rounded-2xl border border-amber-200 bg-white p-6 shadow-[0_6px_24px_rgb(23,32,51,0.04)]"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="warning">Verification Required</Badge>
              <span className="text-xs text-[#788397]">
                {data.created_at_ist}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-[#172033]">
              {recommendation.headline}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#788397]">
              {recommendation.reason}
            </p>
            {recommendation.unverified_disclaimer && (
              <p className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                {recommendation.unverified_disclaimer}
              </p>
            )}
          </div>
        </div>
      </motion.section>
    );
  }

  const breakdown = recommendation.calculation_breakdown;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-2xl border border-[#159B72]/30 bg-white p-6 sm:p-7 shadow-[0_10px_35px_rgb(21,155,114,0.07)]"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        {/* Left: Core Recommendation */}
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="verified">
              <ShieldCheck className="h-3.5 w-3.5" />
              Verified Best Deal
            </Badge>
            <Badge variant="default">{spec.canonical_label}</Badge>
            {recommendation.within_budget === true && spec.budget_inr && (
              <Badge variant="verified">
                Within ₹{spec.budget_inr.toLocaleString("en-IN")} budget
              </Badge>
            )}
            {recommendation.within_budget === false && spec.budget_inr && (
              <Badge variant="warning">
                ₹{Math.abs(recommendation.budget_delta_inr ?? 0).toLocaleString("en-IN")} over budget
              </Badge>
            )}
          </div>

          <h2 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-[#172033]">
            {recommendation.headline}
          </h2>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3">
              <RetailerLogo retailer={recommendedResult.retailer} />
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#788397]">
                  Recommended Retailer
                </p>
                <p className="text-lg font-semibold text-[#172033]">
                  {recommendedResult.retailer_label}
                </p>
              </div>
            </div>

            <div className="h-10 w-px bg-[#E8EBF1] hidden sm:block" />

            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#788397]">
                Effective Invoice Price
              </p>
              <div className="flex items-baseline gap-2.5">
                <span className="text-3xl font-bold tracking-tight text-[#159B72] tabular-nums">
                  {formatINR(recommendation.recommended_effective_price)}
                </span>
                {recommendation.total_instant_savings > 0 && (
                  <span className="text-sm font-medium text-[#159B72] tabular-nums">
                    Save {formatINR(recommendation.total_instant_savings)} instant
                  </span>
                )}
              </div>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[#172033]/85">
            {recommendation.reason}
          </p>

          {/* Trade-offs & Conditions Grid */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#172033]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#159B72]" />
                Seller Reliability
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#788397]">
                {recommendation.seller_reliability_note}
              </p>
            </div>

            <div className="rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#172033]">
                <Truck className="h-3.5 w-3.5 text-[#625BEE]" />
                Delivery Trade-Off
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#788397]">
                {recommendation.delivery_tradeoff_note}
              </p>
            </div>

            <div className="rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#172033]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#625BEE]" />
                Offer Conditions
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#788397]">
                {recommendation.offer_conditions_note}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Transparent Calculation Breakdown + Actions */}
        <div className="w-full lg:w-88 shrink-0 rounded-2xl border border-[#E8EBF1] bg-[#F8F9FC] p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#788397]">
            Transparent Price Breakdown
          </p>

          {breakdown && (
            <div className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-[#172033]">
                <span>Listed selling price</span>
                <span className="font-medium tabular-nums">
                  {formatINR(breakdown.original_selling_price)}
                </span>
              </div>

              <div className="flex items-center justify-between text-[#159B72]">
                <span>Eligible instant discount</span>
                <span className="font-medium tabular-nums">
                  − {formatINR(breakdown.eligible_instant_discount, "₹0")}
                </span>
              </div>

              {breakdown.eligible_coupon_deduction > 0 && (
                <div className="flex items-center justify-between text-[#159B72]">
                  <span>Eligible page coupon</span>
                  <span className="font-medium tabular-nums">
                    − {formatINR(breakdown.eligible_coupon_deduction, "₹0")}
                  </span>
                </div>
              )}

              <div className="border-t border-[#E8EBF1] pt-2.5 flex items-center justify-between">
                <span className="font-semibold text-[#172033]">
                  Effective invoice price
                </span>
                <span className="text-lg font-bold text-[#159B72] tabular-nums">
                  {formatINR(breakdown.final_effective_invoice_price)}
                </span>
              </div>

              {breakdown.separate_cashback_inr > 0 && (
                <div className="rounded-lg bg-white border border-[#E8EBF1] px-2.5 py-2 text-xs text-[#788397]">
                  <span className="font-medium text-[#172033]">
                    Post-purchase cashback (separate):
                  </span>{" "}
                  up to {formatINR(breakdown.separate_cashback_inr)} — not subtracted from invoice.
                </div>
              )}

              {breakdown.assumptions.length > 0 && (
                <ul className="space-y-1 pt-1 text-[11px] text-[#788397]">
                  {breakdown.assumptions.map((a, idx) => (
                    <li key={idx}>• {a}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-col gap-2">
            {isValidHttpUrl(recommendedResult.product_url) && (
              <Button variant="emerald" className="w-full" asChild>
                <a
                  href={recommendedResult.product_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>Buy Verified Deal on {recommendedResult.retailer_label}</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onSaveDeal}
                disabled={isSaving || isSaved}
                className="w-full"
              >
                {isSaved ? (
                  <>
                    <BookmarkCheck className="h-3.5 w-3.5 text-[#159B72]" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>{isSaving ? "Saving..." : "Save Deal"}</span>
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCreateMonitor}
                disabled={
                  monitorStatus === "creating" ||
                  monitorStatus === "created" ||
                  !recommendedResult.product_url
                }
                className="w-full"
              >
                <Bell className="h-3.5 w-3.5 text-[#625BEE]" />
                <span>
                  {monitorStatus === "creating"
                    ? "Setting..."
                    : monitorStatus === "created"
                      ? "Watching"
                      : "Price Alert"}
                </span>
              </Button>
            </div>

            {monitorMsg && (
              <p
                className={`text-[11px] ${
                  monitorStatus === "error" ? "text-red-600" : "text-[#159B72]"
                }`}
              >
                {monitorMsg}
              </p>
            )}
          </div>
        </div>
      </div>

      {recommendation.unverified_disclaimer && (
        <p className="mt-4 rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] px-3.5 py-2 text-xs text-[#788397]">
          {recommendation.unverified_disclaimer}
        </p>
      )}
    </motion.section>
  );
}
