"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, History, TrendingDown, Wallet } from "lucide-react";
import { RETAILER_META, formatINR } from "@/lib/utils";
import type {
  CanonicalProductSpec,
  HistoricalPricePoint,
  RetailerResult,
} from "@/types/dealsense";

interface PriceInsightsProps {
  results: RetailerResult[];
  spec: CanonicalProductSpec;
  historicalPrices: HistoricalPricePoint[];
}

export function PriceInsights({
  results,
  spec,
  historicalPrices,
}: PriceInsightsProps) {
  const chartData = results
    .filter((r) => r.listed_price !== null)
    .map((r) => ({
      retailer: RETAILER_META[r.retailer].shortLabel,
      listedPrice: r.listed_price ?? 0,
      effectivePrice: r.effective_price ?? r.listed_price ?? 0,
      instantSavings:
        (r.calculation_basis?.eligible_instant_discount ?? 0) +
        (r.calculation_basis?.eligible_coupon_deduction ?? 0),
      verified: r.verification_status === "Verified",
    }));

  // Group real historical points by timestamp if at least 2 observations exist
  const hasRealHistory = historicalPrices.length >= 2;
  const historyChartData = hasRealHistory
    ? historicalPrices.map((p) => ({
        time: p.recorded_at_ist.replace(", ", "\n").replace(" IST", ""),
        retailer: RETAILER_META[p.retailer].shortLabel,
        effectivePrice: p.effective_price ?? p.listed_price ?? 0,
        listedPrice: p.listed_price ?? 0,
      }))
    : [];

  const minEffective = chartData.length
    ? Math.min(...chartData.map((d) => d.effectivePrice))
    : null;
  const maxEffective = chartData.length
    ? Math.max(...chartData.map((d) => d.effectivePrice))
    : null;
  const spread =
    minEffective !== null && maxEffective !== null
      ? maxEffective - minEffective
      : null;

  return (
    <section className="rounded-2xl border border-[#E8EBF1] bg-white p-6 shadow-[0_4px_20px_rgb(23,32,51,0.03)]">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#172033]">
            Price Insights & Savings Analytics
          </h2>
          <p className="text-xs text-[#788397]">
            Listed selling price vs effective invoice price across extracted listings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {spread !== null && spread > 0 && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#159B72]/10 px-3 py-1 font-medium text-[#159B72]">
              <TrendingDown className="h-3.5 w-3.5" />
              Spread across retailers: {formatINR(spread)}
            </div>
          )}
          {spec.budget_inr && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#625BEE]/10 px-3 py-1 font-medium text-[#625BEE]">
              <Wallet className="h-3.5 w-3.5" />
              Target Budget: {formatINR(spec.budget_inr)}
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Listed vs Effective Bar Chart */}
        <div className="rounded-xl border border-[#E8EBF1] bg-[#F8F9FC]/60 p-4">
          <div className="mb-3 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#625BEE]" />
            <h3 className="text-sm font-semibold text-[#172033]">
              Listed Price vs Effective Invoice Price
            </h3>
          </div>

          {chartData.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-xs text-[#788397]">
              No live retailer prices available to chart for this run.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 8, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EBF1" />
                  <XAxis
                    dataKey="retailer"
                    tick={{ fill: "#788397", fontSize: 12 }}
                    axisLine={{ stroke: "#E8EBF1" }}
                  />
                  <YAxis
                    tickFormatter={(v: number) =>
                      `₹${Math.round(v / 1000)}k`
                    }
                    tick={{ fill: "#788397", fontSize: 12 }}
                    axisLine={{ stroke: "#E8EBF1" }}
                    domain={["auto", "auto"]}
                  />
                  <Tooltip
                    formatter={(value) => [
                      formatINR(Number(value ?? 0)),
                      "",
                    ]}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E8EBF1",
                      boxShadow: "0 8px 24px rgba(23,32,51,0.08)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  {spec.budget_inr && (
                    <ReferenceLine
                      y={spec.budget_inr}
                      stroke="#625BEE"
                      strokeDasharray="4 4"
                      label={{
                        value: `Budget ${formatINR(spec.budget_inr)}`,
                        fill: "#625BEE",
                        fontSize: 11,
                        position: "insideTopRight",
                      }}
                    />
                  )}
                  <Bar
                    dataKey="listedPrice"
                    name="Listed Price"
                    fill="#CBD5E1"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="effectivePrice"
                    name="Effective Price"
                    radius={[6, 6, 0, 0]}
                  >
                    {chartData.map((entry, idx) => (
                      <Cell
                        key={`cell-${idx}`}
                        fill={
                          entry.verified && entry.effectivePrice === minEffective
                            ? "#159B72"
                            : "#625BEE"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Genuine Historical Price Chart (never fabricated!) */}
        <div className="rounded-xl border border-[#E8EBF1] bg-[#F8F9FC]/60 p-4">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-[#625BEE]" />
            <h3 className="text-sm font-semibold text-[#172033]">
              Observed Price History (Real Searches Only)
            </h3>
          </div>

          {!hasRealHistory ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-[#E8EBF1] bg-white/70 p-6 text-center">
              <History className="h-7 w-7 text-[#788397]/60" />
              <p className="mt-2.5 text-sm font-medium text-[#172033]">
                No prior historical snapshots for {spec.canonical_label}
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#788397]">
                DealSense never invents synthetic price history. Today&apos;s live
                verified observations have been recorded — re-running searches
                over time will build a real trend chart here.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={historyChartData}
                  margin={{ top: 10, right: 12, left: 8, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EBF1" />
                  <XAxis
                    dataKey="time"
                    tick={{ fill: "#788397", fontSize: 10 }}
                    axisLine={{ stroke: "#E8EBF1" }}
                  />
                  <YAxis
                    tickFormatter={(v: number) =>
                      `₹${Math.round(v / 1000)}k`
                    }
                    tick={{ fill: "#788397", fontSize: 12 }}
                    axisLine={{ stroke: "#E8EBF1" }}
                    domain={["auto", "auto"]}
                  />
                  <Tooltip
                    formatter={(value) => [formatINR(Number(value ?? 0)), ""]}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E8EBF1",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line
                    type="monotone"
                    dataKey="listedPrice"
                    name="Observed Listed"
                    stroke="#94A3B8"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="effectivePrice"
                    name="Observed Effective"
                    stroke="#159B72"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
