"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Laptop,
  PackageX,
  ShieldAlert,
  Smartphone,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RetailerLogo } from "@/components/RetailerLogo";
import { cn, formatINR, isValidHttpUrl } from "@/lib/utils";
import type { RetailerResult, VerificationStatus } from "@/types/dealsense";

interface RetailerCardProps {
  result: RetailerResult;
  isWinner: boolean;
  category: "smartphone" | "laptop" | "tablet" | "audio" | "other";
}

function getStatusBadge(status: VerificationStatus) {
  switch (status) {
    case "Verified":
      return (
        <Badge variant="verified">
          <CheckCircle2 className="h-3 w-3" />
          Verified
        </Badge>
      );
    case "Partially verified":
      return (
        <Badge variant="warning">
          <AlertTriangle className="h-3 w-3" />
          Partially verified
        </Badge>
      );
    case "Unverified":
      return (
        <Badge variant="warning">
          <AlertTriangle className="h-3 w-3" />
          Unverified
        </Badge>
      );
    case "Out of stock":
      return (
        <Badge variant="neutral">
          <PackageX className="h-3 w-3" />
          Out of stock
        </Badge>
      );
    case "Blocked":
      return (
        <Badge variant="warning">
          <ShieldAlert className="h-3 w-3" />
          Blocked
        </Badge>
      );
    case "Failed":
      return (
        <Badge variant="error">
          <XCircle className="h-3 w-3" />
          Failed
        </Badge>
      );
  }
}

export function RetailerCard({
  result,
  isWinner,
  category,
}: RetailerCardProps) {
  const [expanded, setExpanded] = useState(false);

  const isHardFailure =
    result.verification_status === "Blocked" ||
    result.verification_status === "Failed";

  const eligibleInstant = result.offers.filter(
    (o) =>
      o.eligibility_status === "Eligible" &&
      (o.benefit_type === "instant_discount" || o.benefit_type === "coupon")
  );
  const cashbackCount = result.offers.filter(
    (o) => o.benefit_type === "cashback" && o.eligibility_status === "Eligible"
  ).length;

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cn(
        "flex flex-col justify-between rounded-2xl border bg-white p-5 transition-all duration-200",
        isWinner
          ? "border-[#159B72]/45 ring-1 ring-[#159B72]/20 shadow-[0_10px_30px_rgb(21,155,114,0.08)]"
          : "border-[#E8EBF1] shadow-[0_4px_18px_rgb(23,32,51,0.03)] hover:border-[#D3DAE6]"
      )}
    >
      <div>
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <RetailerLogo retailer={result.retailer} />
            <div>
              <h3 className="text-sm font-semibold text-[#172033]">
                {result.retailer_label}
              </h3>
              {isWinner && (
                <p className="text-[11px] font-semibold text-[#159B72]">
                  Lowest Verified Effective Price
                </p>
              )}
            </div>
          </div>
          {getStatusBadge(result.verification_status)}
        </div>

        {/* Failure State */}
        {isHardFailure ? (
          <div className="mt-5 rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] p-4">
            <p className="text-xs font-semibold text-[#172033]">
              Live extraction unavailable
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#788397]">
              {result.failure_reason ??
                "This retailer could not be verified during the live session."}
            </p>
            <p className="mt-3 flex items-center gap-1 text-[11px] text-[#788397]">
              <Clock className="h-3 w-3" />
              Checked: {result.retrieved_at_ist}
            </p>
          </div>
        ) : (
          <>
            {/* Product Visual + Title */}
            <div className="mt-4 flex gap-3 items-start">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] p-1">
                {isValidHttpUrl(result.image_url) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={result.image_url}
                    alt={result.listed_title ?? result.retailer_label}
                    className="h-full w-full object-contain"
                  />
                ) : category === "laptop" ? (
                  <Laptop className="h-6 w-6 text-[#788397]" />
                ) : (
                  <Smartphone className="h-6 w-6 text-[#788397]" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-medium leading-snug text-[#172033]">
                  {result.listed_title ?? "Listing title not available"}
                </p>
                <p className="mt-1 text-xs text-[#788397]">
                  Variant:{" "}
                  <span className="font-medium text-[#172033]">
                    {result.matched_variant ?? "Could not confirm"}
                  </span>
                </p>
              </div>
            </div>

            {/* Price Block */}
            <div className="mt-5 rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#788397]">
                  Effective Invoice Price
                </span>
                <span className="text-[11px] font-medium text-[#788397]">
                  Match {result.match_confidence}%
                </span>
              </div>

              <div className="mt-1 flex items-baseline gap-2">
                <span
                  className={cn(
                    "text-2xl font-bold tracking-tight tabular-nums",
                    isWinner
                      ? "text-[#159B72]"
                      : result.effective_price !== null
                        ? "text-[#172033]"
                        : "text-amber-700 text-base"
                  )}
                >
                  {result.effective_price !== null
                    ? formatINR(result.effective_price)
                    : "Price could not be verified"}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#788397]">
                <span>
                  Listed:{" "}
                  <strong className="font-medium text-[#172033] tabular-nums">
                    {formatINR(result.listed_price)}
                  </strong>
                </span>
                {result.mrp !== null && (
                  <span>
                    MRP:{" "}
                    <span className="line-through tabular-nums">
                      {formatINR(result.mrp)}
                    </span>
                  </span>
                )}
                {result.discount_pct !== null && (
                  <span className="font-medium text-[#159B72] tabular-nums">
                    {result.discount_pct}% off MRP
                  </span>
                )}
              </div>

              {result.price_changed_on_verify &&
                result.previous_listed_price !== undefined && (
                  <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
                    Price updated on re-check:{" "}
                    {formatINR(result.previous_listed_price)} →{" "}
                    {formatINR(result.listed_price)}
                  </p>
                )}
            </div>

            {/* Key Facts */}
            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#788397]">
                  <Store className="h-3.5 w-3.5" />
                  Seller
                </dt>
                <dd className="truncate font-medium text-[#172033] max-w-[60%] text-right">
                  {result.seller ?? "Not available"}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#788397]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Availability
                </dt>
                <dd className="truncate font-medium text-[#172033] max-w-[60%] text-right">
                  {result.availability ?? "Not available"}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#788397]">
                  <Truck className="h-3.5 w-3.5" />
                  Delivery
                </dt>
                <dd className="truncate font-medium text-[#172033] max-w-[60%] text-right">
                  {result.delivery_estimate ?? "Not available"}
                  {result.pincode_checked ? ` (${result.pincode_checked})` : ""}
                </dd>
              </div>
            </dl>

            {/* Eligible Offer Summary */}
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {eligibleInstant.length > 0 ? (
                eligibleInstant.map((offer) => (
                  <Badge key={offer.id} variant="verified" className="text-[11px]">
                    {offer.issuing_bank ?? "Coupon"}: −
                    {formatINR(offer.computed_deduction_inr)}
                  </Badge>
                ))
              ) : (
                <Badge variant="neutral" className="text-[11px]">
                  No eligible instant discount
                </Badge>
              )}
              {cashbackCount > 0 && (
                <Badge variant="accent" className="text-[11px]">
                  +{cashbackCount} cashback offer(s)
                </Badge>
              )}
            </div>

            {result.mismatch_reasons.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-900">
                {result.mismatch_reasons[0]}
              </div>
            )}

            {/* Expandable Details */}
            {expanded && (
              <div className="mt-3.5 space-y-2 border-t border-[#E8EBF1] pt-3 text-[11px] text-[#788397]">
                {result.calculation_basis &&
                  result.calculation_basis.steps.length > 0 && (
                    <div>
                      <p className="font-semibold text-[#172033] mb-1">
                        Calculation Basis
                      </p>
                      {result.calculation_basis.steps.map((s, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between tabular-nums"
                        >
                          <span>{s.label}</span>
                          <span>
                            {s.operation === "subtract" ? "− " : ""}
                            {formatINR(s.amount_inr)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                {result.verification_notes.length > 0 && (
                  <div>
                    <p className="font-semibold text-[#172033] mb-1">
                      Verification Log
                    </p>
                    <ul className="space-y-0.5">
                      {result.verification_notes.map((n, i) => (
                        <li key={i}>• {n}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Card Footer */}
      <div className="mt-4 pt-3 border-t border-[#E8EBF1] space-y-2.5">
        <div className="flex items-center justify-between text-[11px] text-[#788397]">
          <span className="flex items-center gap-1 truncate">
            <Clock className="h-3 w-3 shrink-0" />
            {result.retrieved_at_ist}
          </span>
          {!isHardFailure && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-0.5 font-medium text-[#625BEE] hover:underline cursor-pointer shrink-0"
            >
              {expanded ? (
                <>
                  <span>Less</span>
                  <ChevronUp className="h-3 w-3" />
                </>
              ) : (
                <>
                  <span>Audit log</span>
                  <ChevronDown className="h-3 w-3" />
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex gap-2">
          {isValidHttpUrl(result.product_url) ? (
            <Button
              variant={isWinner ? "emerald" : "outline"}
              size="sm"
              className="w-full"
              asChild
            >
              <a
                href={result.product_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>Open on {result.retailer_label}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          ) : (
            <Button variant="outline" size="sm" className="w-full" disabled>
              Direct product URL unavailable
            </Button>
          )}
        </div>
      </div>
    </motion.article>
  );
}
