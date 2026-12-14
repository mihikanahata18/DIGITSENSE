"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CardType, SearchInput } from "@/types/dealsense";

const POPULAR_SUGGESTIONS: Array<{
  label: string;
  input: SearchInput;
}> = [
  {
    label: "iPhone 16 128GB Black · HDFC Credit · Vellore",
    input: {
      query:
        "Compare iPhone 16 128GB black across all websites with HDFC credit card offers in Vellore",
      storage: "128 GB",
      colour: "Black",
      pincode: "632014",
      bank: "HDFC",
      card_type: "credit",
    },
  },
  {
    label: "Samsung Galaxy S25 12GB 256GB Navy · ₹80,000",
    input: {
      query: "Samsung Galaxy S25",
      ram: "12 GB",
      storage: "256 GB",
      colour: "Navy",
      pincode: "632014",
      bank: "HDFC",
      card_type: "credit",
      budget: 80000,
    },
  },
  {
    label: "MacBook Air M3 16GB 256GB · ICICI Credit",
    input: {
      query: "Apple MacBook Air M3 13-inch",
      ram: "16 GB",
      storage: "256 GB",
      bank: "ICICI",
      card_type: "credit",
      pincode: "560001",
    },
  },
  {
    label: "OnePlus 13 12GB 256GB · SBI Credit",
    input: {
      query: "OnePlus 13 5G",
      ram: "12 GB",
      storage: "256 GB",
      bank: "SBI",
      card_type: "credit",
      pincode: "400001",
    },
  },
];

const RAM_OPTIONS = ["", "8 GB", "12 GB", "16 GB", "24 GB", "32 GB"];
const STORAGE_OPTIONS = ["", "128 GB", "256 GB", "512 GB", "1 TB"];
const BANK_OPTIONS = [
  "",
  "HDFC",
  "ICICI",
  "SBI",
  "Axis",
  "Kotak",
  "OneCard",
  "IDFC First",
  "HSBC",
  "Amex",
];

interface SearchComposerProps {
  initialValues?: Partial<SearchInput>;
  onSubmit: (input: SearchInput) => void;
  isLoading?: boolean;
  compact?: boolean;
  defaultExpanded?: boolean;
}

export function SearchComposer({
  initialValues,
  onSubmit,
  isLoading = false,
  compact = false,
  defaultExpanded = false,
}: SearchComposerProps) {
  const [query, setQuery] = useState(initialValues?.query ?? "");
  const [ram, setRam] = useState(initialValues?.ram ?? "");
  const [storage, setStorage] = useState(initialValues?.storage ?? "");
  const [colour, setColour] = useState(initialValues?.colour ?? "");
  const [pincode, setPincode] = useState(initialValues?.pincode ?? "");
  const [bank, setBank] = useState(initialValues?.bank ?? "");
  const [cardType, setCardType] = useState<CardType | "">(
    initialValues?.card_type ?? ""
  );
  const [budget, setBudget] = useState(
    initialValues?.budget ? String(initialValues.budget) : ""
  );
  const [showFilters, setShowFilters] = useState(
    defaultExpanded ||
      Boolean(
        initialValues?.ram ||
          initialValues?.storage ||
          initialValues?.colour ||
          initialValues?.pincode ||
          initialValues?.bank ||
          initialValues?.budget
      )
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setValidationError(
        "Enter a smartphone, laptop, or gadget model (or a natural-language query)."
      );
      return;
    }
    if (pincode.trim() && !/^[1-9]\d{5}$/.test(pincode.trim())) {
      setValidationError("Enter a valid 6-digit Indian delivery pincode (e.g. 632014).");
      return;
    }
    setValidationError(null);

    const parsedBudget = budget.trim()
      ? Number(budget.replace(/,/g, ""))
      : null;

    onSubmit({
      query: query.trim(),
      ram: ram || undefined,
      storage: storage || undefined,
      colour: colour.trim() || undefined,
      pincode: pincode.trim() || undefined,
      bank: bank || undefined,
      card_type: cardType || undefined,
      budget:
        parsedBudget && Number.isFinite(parsedBudget) && parsedBudget > 0
          ? parsedBudget
          : null,
    });
  };

  const applySuggestion = (s: SearchInput) => {
    setQuery(s.query);
    setRam(s.ram ?? "");
    setStorage(s.storage ?? "");
    setColour(s.colour ?? "");
    setPincode(s.pincode ?? "");
    setBank(s.bank ?? "");
    setCardType(s.card_type ?? "");
    setBudget(s.budget ? String(s.budget) : "");
    setValidationError(null);
    onSubmit(s);
  };

  const activeFilterCount = [
    ram,
    storage,
    colour,
    pincode,
    bank,
    cardType,
    budget,
  ].filter(Boolean).length;

  return (
    <div className="w-full">
      <form
        onSubmit={handleSubmit}
        className={cn(
          "rounded-2xl border border-[#E8EBF1] bg-white shadow-[0_8px_30px_rgb(23,32,51,0.05)] transition-all focus-within:border-[#625BEE]/45 focus-within:ring-4 focus-within:ring-[#625BEE]/8",
          compact ? "p-3 sm:p-4" : "p-4 sm:p-5"
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#788397]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g. Compare iPhone 16 128GB black with HDFC credit card in Vellore"
              aria-label="Product name or natural language query"
              className="h-12 w-full rounded-xl bg-[#F8F9FC] pl-11 pr-4 text-sm sm:text-base text-[#172033] placeholder:text-[#788397]/80 border border-transparent focus:border-[#625BEE]/30 focus:bg-white focus:outline-none transition-colors"
            />
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => setShowFilters((v) => !v)}
              className="h-12 px-3.5 text-sm font-medium text-[#172033]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#625BEE]" />
              <span>Specs & Card</span>
              {activeFilterCount > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#625BEE] px-1.5 text-[11px] font-semibold text-white">
                  {activeFilterCount}
                </span>
              )}
              {showFilters ? (
                <ChevronUp className="h-4 w-4 text-[#788397]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#788397]" />
              )}
            </Button>

            <Button
              type="submit"
              size="lg"
              disabled={isLoading}
              className="h-12 px-6 font-semibold flex-1 sm:flex-initial"
            >
              <Sparkles className="h-4 w-4" />
              <span>{isLoading ? "Searching..." : "Compare Live Prices"}</span>
            </Button>
          </div>
        </div>

        {validationError && (
          <p className="mt-2.5 text-xs font-medium text-red-600">
            {validationError}
          </p>
        )}

        {showFilters && (
          <div className="mt-4 border-t border-[#E8EBF1] pt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#788397]">
                RAM (Optional)
              </label>
              <select
                value={ram}
                onChange={(e) => setRam(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] px-3 text-sm text-[#172033] focus:border-[#625BEE] focus:bg-white focus:outline-none"
              >
                <option value="">Any / Auto-detect</option>
                {RAM_OPTIONS.filter(Boolean).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#788397]">
                Storage (Optional)
              </label>
              <select
                value={storage}
                onChange={(e) => setStorage(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] px-3 text-sm text-[#172033] focus:border-[#625BEE] focus:bg-white focus:outline-none"
              >
                <option value="">Any / Auto-detect</option>
                {STORAGE_OPTIONS.filter(Boolean).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#788397]">
                Colour (Optional)
              </label>
              <input
                type="text"
                value={colour}
                onChange={(e) => setColour(e.target.value)}
                placeholder="e.g. Black, Navy, Silver"
                className="h-10 w-full rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] px-3 text-sm text-[#172033] placeholder:text-[#788397]/70 focus:border-[#625BEE] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#788397]">
                <MapPin className="h-3.5 w-3.5" />
                Delivery Pincode
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                placeholder="e.g. 632014"
                className="h-10 w-full rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] px-3 text-sm tabular-nums text-[#172033] placeholder:text-[#788397]/70 focus:border-[#625BEE] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#788397]">
                <CreditCard className="h-3.5 w-3.5" />
                Bank Name
              </label>
              <select
                value={bank}
                onChange={(e) => setBank(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] px-3 text-sm text-[#172033] focus:border-[#625BEE] focus:bg-white focus:outline-none"
              >
                <option value="">No specific bank</option>
                {BANK_OPTIONS.filter(Boolean).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#788397]">
                Card Type
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] p-1">
                {[
                  { value: "", label: "Any" },
                  { value: "credit", label: "Credit" },
                  { value: "debit", label: "Debit" },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setCardType(opt.value as CardType | "")}
                    className={cn(
                      "h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                      cardType === opt.value
                        ? "bg-white text-[#172033] shadow-xs"
                        : "text-[#788397] hover:text-[#172033]"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#788397]">
                <Wallet className="h-3.5 w-3.5" />
                Target Budget (INR, Optional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={budget}
                onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, ""))}
                placeholder="e.g. 80000"
                className="h-10 w-full rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] px-3 text-sm tabular-nums text-[#172033] placeholder:text-[#788397]/70 focus:border-[#625BEE] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        )}
      </form>

      {!compact && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs font-medium text-[#788397]">
            Try a live query:
          </span>
          {POPULAR_SUGGESTIONS.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={isLoading}
              onClick={() => applySuggestion(item.input)}
              className="rounded-full border border-[#E8EBF1] bg-white px-3 py-1.5 text-xs font-medium text-[#172033] shadow-2xs transition-all hover:border-[#625BEE]/40 hover:bg-[#625BEE]/5 hover:text-[#625BEE] cursor-pointer disabled:opacity-50"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
