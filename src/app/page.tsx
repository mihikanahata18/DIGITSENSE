"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgePercent,
  CheckCircle2,
  Cpu,
  Globe,
  ShieldCheck,
} from "lucide-react";
import { SearchComposer } from "@/components/SearchComposer";
import { RetailerLogo } from "@/components/RetailerLogo";
import { RETAILER_IDS, RETAILER_META } from "@/lib/utils";
import type { SearchInput } from "@/types/dealsense";

export default function LandingPage() {
  const router = useRouter();

  const handleSearch = (input: SearchInput) => {
    const params = new URLSearchParams();
    params.set("q", input.query);
    if (input.ram) params.set("ram", input.ram);
    if (input.storage) params.set("storage", input.storage);
    if (input.colour) params.set("colour", input.colour);
    if (input.pincode) params.set("pincode", input.pincode);
    if (input.bank) params.set("bank", input.bank);
    if (input.card_type) params.set("card_type", input.card_type);
    if (input.budget) params.set("budget", String(input.budget));
    params.set("autostart", "1");
    router.push(`/search?${params.toString()}`);
  };

  const features = [
    {
      icon: Globe,
      title: "Live retailer comparison",
      description:
        "TinyFish live browser agents open actual product pages across Amazon, Flipkart, Croma, and Reliance Digital — never relying on stale search snippets.",
    },
    {
      icon: BadgePercent,
      title: "Personalised bank offers",
      description:
        "Inspects expandable bank offer drawers, checks your exact card type, minimum order value, and caps, and keeps cashback or EMI strictly separate.",
    },
    {
      icon: ShieldCheck,
      title: "Transparent final price",
      description:
        "Deterministic invoice math plus second-pass re-verification on shortlisted listings before recommending where you should buy.",
    },
  ];

  return (
    <div className="relative overflow-hidden">
      {/* Subtle top ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-[#625BEE]/[0.06] via-[#625BEE]/[0.02] to-transparent"
      />

      {/* Hero Section */}
      <section className="relative mx-auto max-w-5xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E8EBF1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#172033] shadow-2xs">
            <span className="h-2 w-2 rounded-full bg-[#159B72]" />
            <span>Powered by TinyFish Live Web Agents · Accuracy-First</span>
          </div>

          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-[#172033] sm:text-5xl lg:text-6xl">
            Your next gadget.{" "}
            <span className="text-[#625BEE]">Your smartest deal.</span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[#788397] sm:text-lg">
            Compare live prices, unlock eligible bank offers, and discover what
            you&apos;ll actually pay.
          </p>
        </motion.div>

        {/* Search Bar */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08 }}
          className="mt-9"
        >
          <SearchComposer onSubmit={handleSearch} />
        </motion.div>

        {/* Retailer Strip */}
        <div className="mt-10 flex flex-col items-center gap-3">
          <p className="text-xs font-medium uppercase tracking-wider text-[#788397]">
            Live product-page verification across
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-7">
            {RETAILER_IDS.map((id) => (
              <div
                key={id}
                className="flex items-center gap-2 rounded-xl border border-[#E8EBF1] bg-white px-3.5 py-2 shadow-2xs"
              >
                <RetailerLogo retailer={id} size="sm" />
                <span className="text-xs font-semibold text-[#172033]">
                  {RETAILER_META[id].label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Three Feature Highlights */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {features.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <motion.div
                key={feat.title}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.1 + idx * 0.05 }}
                className="rounded-2xl border border-[#E8EBF1] bg-white p-6 shadow-[0_4px_20px_rgb(23,32,51,0.03)]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#625BEE]/10 text-[#625BEE]">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-[#172033]">
                  {feat.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#788397]">
                  {feat.description}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Architecture Transparency Strip */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-[#E8EBF1] bg-white p-6 sm:p-8 shadow-[0_4px_20px_rgb(23,32,51,0.03)]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#625BEE]">
                <Cpu className="h-3.5 w-3.5" />
                8-Agent Verification Architecture
              </div>
              <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-[#172033]">
                Accuracy over quantity. Zero fabricated figures.
              </h2>
              <p className="mt-1 text-sm text-[#788397]">
                Every price is read twice from live product pages, checked for exact
                RAM/storage/colour match, verified against bank T&amp;Cs, and
                re-opened before recommendation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push("/search")}
              className="inline-flex items-center gap-2 self-start rounded-xl bg-[#172033] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#232F4A] cursor-pointer shrink-0"
            >
              <span>Open Comparison Studio</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              "1. Query & Ambiguity Check",
              "2. TinyFish Parallel Search",
              "3. Variant & Condition Match",
              "4. Dual-Read Price Check",
              "5. Bank Offer Eligibility",
              "6. Deterministic Math",
              "7. Shortlist Re-Verification",
              "8. Evidence Recommendation",
            ].map((step) => (
              <div
                key={step}
                className="flex items-center gap-2 rounded-xl border border-[#E8EBF1] bg-[#F8F9FC] px-3 py-2.5 text-xs font-medium text-[#172033]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#159B72]" />
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
