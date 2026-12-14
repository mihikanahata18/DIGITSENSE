"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Clock,
  ExternalLink,
  History,
  Play,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RetailerLogo } from "@/components/RetailerLogo";
import { formatINR, isValidHttpUrl } from "@/lib/utils";
import type {
  CanonicalProductSpec,
  SavedProductRecord,
  SearchHistoryEntry,
} from "@/types/dealsense";

export default function HistoryPage() {
  const router = useRouter();
  const [saved, setSaved] = useState<SavedProductRecord[]>([]);
  const [history, setHistory] = useState<SearchHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sRes, hRes] = await Promise.all([
        fetch("/api/saved"),
        fetch("/api/history"),
      ]);
      const sJson = (await sRes.json()) as { saved?: SavedProductRecord[] };
      const hJson = (await hRes.json()) as { history?: SearchHistoryEntry[] };
      setSaved(sJson.saved ?? []);
      setHistory(hJson.history ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const rerunSpec = (spec: CanonicalProductSpec) => {
    const params = new URLSearchParams();
    params.set("q", spec.raw_query || spec.canonical_label);
    if (spec.ram_gb) params.set("ram", `${spec.ram_gb} GB`);
    if (spec.storage_label) params.set("storage", spec.storage_label);
    if (spec.colour) params.set("colour", spec.colour);
    if (spec.pincode) params.set("pincode", spec.pincode);
    if (spec.bank) params.set("bank", spec.bank);
    if (spec.card_type) params.set("card_type", spec.card_type);
    if (spec.budget_inr) params.set("budget", String(spec.budget_inr));
    params.set("autostart", "1");
    router.push(`/search?${params.toString()}`);
  };

  const handleRemoveSaved = async (id: string) => {
    await fetch(`/api/saved?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    setSaved((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDeleteHistory = async (id: string) => {
    await fetch(`/api/history?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#172033]">
          Saved Products &amp; Search History
        </h1>
        <p className="mt-1 text-sm text-[#788397]">
          Historical prices shown here are timestamped snapshots from your past
          searches — always click Re-run Live to fetch current prices.
        </p>
      </div>

      {/* Saved Products */}
      <section className="rounded-2xl border border-[#E8EBF1] bg-white p-6 shadow-[0_4px_20px_rgb(23,32,51,0.03)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-[#625BEE]" />
            <h2 className="text-lg font-semibold text-[#172033]">
              Saved Products
            </h2>
          </div>
          <Badge variant="default">{saved.length} saved</Badge>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-[#788397]">Loading saved deals...</p>
        ) : saved.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#E8EBF1] bg-[#F8F9FC] p-8 text-center">
            <p className="text-sm font-medium text-[#172033]">
              No saved products yet
            </p>
            <p className="mt-1 text-xs text-[#788397]">
              Run a live comparison and click &ldquo;Save Deal&rdquo; to track a
              gadget here.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {saved.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[#E8EBF1] bg-[#F8F9FC]/60 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {item.best_retailer && (
                        <RetailerLogo retailer={item.best_retailer} size="sm" />
                      )}
                      <div>
                        <h3 className="text-sm font-semibold text-[#172033]">
                          {item.canonical_label}
                        </h3>
                        <p className="text-xs text-[#788397] flex items-center gap-1 mt-0.5">
                          <Clock className="h-3 w-3" />
                          Snapshot: {item.last_retrieved_at_ist}
                        </p>
                      </div>
                    </div>
                    <Badge variant="warning">Historical Snapshot</Badge>
                  </div>

                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-xs text-[#788397]">
                      Previously verified effective price:
                    </span>
                    <span className="text-base font-bold text-[#172033] tabular-nums">
                      {formatINR(item.best_effective_price)}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => rerunSpec(item.spec)}
                    className="flex-1"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Re-run Live Search</span>
                  </Button>

                  {isValidHttpUrl(item.best_product_url) && (
                    <Button size="sm" variant="outline" asChild>
                      <a
                        href={item.best_product_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleRemoveSaved(item.id)}
                    aria-label="Remove saved product"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Previous Comparisons */}
      <section className="rounded-2xl border border-[#E8EBF1] bg-white p-6 shadow-[0_4px_20px_rgb(23,32,51,0.03)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-[#625BEE]" />
            <h2 className="text-lg font-semibold text-[#172033]">
              Previous Comparisons
            </h2>
          </div>
          <Badge variant="default">{history.length} runs</Badge>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-[#788397]">
            Loading comparison history...
          </p>
        ) : history.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#E8EBF1] bg-[#F8F9FC] p-8 text-center">
            <p className="text-sm font-medium text-[#172033]">
              No previous search runs yet
            </p>
            <p className="mt-1 text-xs text-[#788397]">
              Completed live searches automatically appear here with full
              timestamps.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {history.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-3 rounded-xl border border-[#E8EBF1] bg-[#F8F9FC]/60 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#172033]">
                      {entry.canonical_label}
                    </span>
                    <Badge variant="neutral">Historical Snapshot</Badge>
                    {entry.recommendation.has_verified_deal &&
                      entry.recommendation.recommended_retailer_label && (
                        <Badge variant="verified">
                          Best at time:{" "}
                          {entry.recommendation.recommended_retailer_label} (
                          {formatINR(
                            entry.recommendation.recommended_effective_price
                          )}
                          )
                        </Badge>
                      )}
                  </div>
                  <p className="text-xs text-[#788397]">
                    Query: &ldquo;{entry.raw_query}&rdquo; · Retrieved{" "}
                    {entry.created_at_ist}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => rerunSpec(entry.spec)}
                  >
                    <Play className="h-3.5 w-3.5 text-[#625BEE]" />
                    <span>Re-run Live</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDeleteHistory(entry.id)}
                    aria-label="Delete history entry"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
