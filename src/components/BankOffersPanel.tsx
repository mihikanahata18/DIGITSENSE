"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  CreditCard,
  ExternalLink,
  Gift,
  HelpCircle,
  Percent,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { RetailerLogo } from "@/components/RetailerLogo";
import { cn, formatINR, isValidHttpUrl } from "@/lib/utils";
import type {
  BankOffer,
  CanonicalProductSpec,
  RetailerResult,
} from "@/types/dealsense";

interface BankOffersPanelProps {
  results: RetailerResult[];
  spec: CanonicalProductSpec;
}

type OfferTab = "eligible" | "cashback" | "emi" | "ineligible" | "other";

export function BankOffersPanel({ results, spec }: BankOffersPanelProps) {
  const [activeTab, setActiveTab] = useState<OfferTab>("eligible");
  const [expandedOfferIds, setExpandedOfferIds] = useState<Record<string, boolean>>({});

  const toggleOffer = (id: string) => {
    setExpandedOfferIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allOffers = results.flatMap((r) =>
    r.offers.map((offer) => ({
      retailer: r.retailer,
      retailer_label: r.retailer_label,
      offer,
    }))
  );

  const eligibleInstantOffers = allOffers.filter(
    (x) =>
      x.offer.eligibility_status === "Eligible" &&
      (x.offer.benefit_type === "instant_discount" ||
        x.offer.benefit_type === "coupon")
  );

  const cashbackOffers = allOffers.filter(
    (x) => x.offer.benefit_type === "cashback"
  );

  const emiOffers = allOffers.filter(
    (x) => x.offer.benefit_type === "no_cost_emi"
  );

  const ineligibleOffers = allOffers.filter(
    (x) =>
      x.offer.eligibility_status === "Ineligible" &&
      x.offer.benefit_type !== "cashback" &&
      x.offer.benefit_type !== "no_cost_emi"
  );

  const otherOffers = allOffers.filter(
    (x) =>
      x.offer.benefit_type === "exchange" ||
      x.offer.benefit_type === "bundle" ||
      x.offer.benefit_type === "other" ||
      (x.offer.eligibility_status === "Unclear" &&
        x.offer.benefit_type === "instant_discount")
  );

  const tabs: Array<{
    id: OfferTab;
    label: string;
    count: number;
  }> = [
    { id: "eligible", label: "Eligible Instant Offers", count: eligibleInstantOffers.length },
    { id: "cashback", label: "Cashback (Separate)", count: cashbackOffers.length },
    { id: "emi", label: "No-Cost EMI", count: emiOffers.length },
    { id: "ineligible", label: "Ineligible Offers", count: ineligibleOffers.length },
    { id: "other", label: "Other / Unclear", count: otherOffers.length },
  ];

  const currentList =
    activeTab === "eligible"
      ? eligibleInstantOffers
      : activeTab === "cashback"
        ? cashbackOffers
        : activeTab === "emi"
          ? emiOffers
          : activeTab === "ineligible"
            ? ineligibleOffers
            : otherOffers;

  const renderEligibilityBadge = (offer: BankOffer) => {
    if (offer.eligibility_status === "Eligible") {
      return (
        <Badge variant="verified">
          <CheckCircle2 className="h-3 w-3" />
          Eligible
        </Badge>
      );
    }
    if (offer.eligibility_status === "Ineligible") {
      return (
        <Badge variant="error">
          <XCircle className="h-3 w-3" />
          Ineligible
        </Badge>
      );
    }
    return (
      <Badge variant="warning">
        <HelpCircle className="h-3 w-3" />
        Unclear
      </Badge>
    );
  };

  return (
    <section className="rounded-2xl border border-[#E8EBF1] bg-white p-6 shadow-[0_4px_20px_rgb(23,32,51,0.03)]">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#172033]">
            Bank Offers & Eligibility Audit
          </h2>
          <p className="text-xs text-[#788397]">
            {spec.bank
              ? `Evaluated against ${spec.bank} ${spec.card_type ?? "card"} — cashback, no-cost EMI, and ineligible offers are strictly excluded from invoice deductions.`
              : "No bank card selected — bank-specific offers are held as Unclear so unverified savings are never assumed."}
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#788397]">
          <CreditCard className="h-4 w-4 text-[#625BEE]" />
          <span>{allOffers.length} total offers inspected</span>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="mt-5 flex flex-wrap gap-2 border-b border-[#E8EBF1] pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
              activeTab === tab.id
                ? "bg-[#625BEE] text-white shadow-2xs"
                : "bg-[#F8F9FC] text-[#788397] hover:bg-[#F1F4FA] hover:text-[#172033]"
            )}
          >
            <span>{tab.label}</span>
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                activeTab === tab.id
                  ? "bg-white/20 text-white"
                  : "bg-white text-[#172033] border border-[#E8EBF1]"
              )}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Offers List */}
      <div className="mt-4 space-y-3">
        {currentList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E8EBF1] bg-[#F8F9FC] p-6 text-center">
            <p className="text-sm font-medium text-[#172033]">
              No offers in this category
            </p>
            <p className="mt-1 text-xs text-[#788397]">
              {activeTab === "eligible"
                ? "No eligible instant bank discounts or coupons were confirmed across the extracted product pages for your selected card."
                : "Nothing reported in this category from the live retailer product pages."}
            </p>
          </div>
        ) : (
          currentList.map(({ retailer, retailer_label, offer }) => {
            const isOpen = Boolean(expandedOfferIds[offer.id]);
            return (
              <div
                key={offer.id}
                className="rounded-xl border border-[#E8EBF1] bg-[#F8F9FC]/60 p-4 transition-colors hover:bg-[#F8F9FC]"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <RetailerLogo retailer={retailer} size="sm" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#172033]">
                          {offer.provider}
                        </span>
                        {renderEligibilityBadge(offer)}
                        <Badge variant="default" className="text-[11px]">
                          {retailer_label}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#788397]">
                        {offer.eligibility_reason}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="text-xs font-semibold text-[#172033] tabular-nums">
                        {offer.amount_or_percentage}
                      </p>
                      <p className="text-[11px] text-[#788397]">
                        {offer.issuing_bank ?? "Retailer"} · {offer.instrument}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleOffer(offer.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E8EBF1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172033] hover:bg-[#F1F4FA] cursor-pointer"
                    >
                      <span>Terms</span>
                      {isOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-[#E8EBF1] pt-3 text-xs text-[#788397] sm:grid-cols-2 lg:grid-cols-4">
                    <div className="flex items-start gap-1.5">
                      <Percent className="h-3.5 w-3.5 mt-0.5 text-[#625BEE]" />
                      <div>
                        <span className="block font-medium text-[#172033]">
                          Max Discount Cap
                        </span>
                        {offer.maximum_discount
                          ? formatINR(offer.maximum_discount)
                          : "Not specified"}
                      </div>
                    </div>

                    <div className="flex items-start gap-1.5">
                      <Coins className="h-3.5 w-3.5 mt-0.5 text-[#625BEE]" />
                      <div>
                        <span className="block font-medium text-[#172033]">
                          Min Transaction
                        </span>
                        {offer.minimum_order_value
                          ? formatINR(offer.minimum_order_value)
                          : "Not specified"}
                      </div>
                    </div>

                    <div className="flex items-start gap-1.5">
                      <Gift className="h-3.5 w-3.5 mt-0.5 text-[#625BEE]" />
                      <div>
                        <span className="block font-medium text-[#172033]">
                          Validity
                        </span>
                        {offer.validity}
                      </div>
                    </div>

                    <div>
                      <span className="block font-medium text-[#172033]">
                        Conditions & T&C
                      </span>
                      <p className="mt-0.5 line-clamp-3">{offer.conditions}</p>
                      {isValidHttpUrl(offer.source_url) && (
                        <a
                          href={offer.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#625BEE] hover:underline"
                        >
                          Verify on source <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
