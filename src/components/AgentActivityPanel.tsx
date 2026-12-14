"use client";

import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Radio,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { RetailerLogo } from "@/components/RetailerLogo";
import { RETAILER_IDS, RETAILER_META, cn } from "@/lib/utils";
import type {
  PipelineStage,
  RetailerId,
  RetailerLiveState,
} from "@/types/dealsense";

export interface RetailerActivityItem {
  state: RetailerLiveState;
  message: string;
  streamingUrl?: string | null;
  updatedAtIst?: string;
}

interface AgentActivityPanelProps {
  currentStage: PipelineStage;
  stageMessage: string;
  retailers: Record<RetailerId, RetailerActivityItem>;
  isRunning: boolean;
}

const STAGE_STEPS: Array<{ id: PipelineStage; label: string }> = [
  { id: "understanding_query", label: "Query & Variant Spec" },
  { id: "searching_retailers", label: "Live Retailer Search" },
  { id: "matching_variants", label: "Matching & Offer Math" },
  { id: "verifying_shortlisted", label: "Second-Pass Verification" },
  { id: "generating_recommendation", label: "Final Recommendation" },
];

function getStageIndex(stage: PipelineStage): number {
  if (stage === "completed") return STAGE_STEPS.length;
  const idx = STAGE_STEPS.findIndex((s) => s.id === stage);
  return idx >= 0 ? idx : 0;
}

export function AgentActivityPanel({
  currentStage,
  stageMessage,
  retailers,
  isRunning,
}: AgentActivityPanelProps) {
  const activeStageIdx = getStageIndex(currentStage);

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-2xl border border-[#E8EBF1] bg-white p-5 shadow-[0_4px_20px_rgb(23,32,51,0.03)]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-xl",
              isRunning
                ? "bg-[#625BEE]/10 text-[#625BEE]"
                : "bg-[#159B72]/10 text-[#159B72]"
            )}
          >
            {isRunning ? (
              <Radio className="h-4 w-4 animate-pulse" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#172033]">
              {isRunning
                ? "Live Multi-Agent Execution"
                : "Multi-Agent Pipeline Complete"}
            </h2>
            <p className="text-xs text-[#788397]">{stageMessage}</p>
          </div>
        </div>

        {/* Stage breadcrumb */}
        <div className="flex flex-wrap items-center gap-1.5">
          {STAGE_STEPS.map((step, i) => {
            const done = activeStageIdx > i || currentStage === "completed";
            const active = isRunning && activeStageIdx === i;
            return (
              <span
                key={step.id}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border",
                  done
                    ? "border-[#159B72]/25 bg-[#159B72]/8 text-[#159B72]"
                    : active
                      ? "border-[#625BEE]/30 bg-[#625BEE]/10 text-[#625BEE]"
                      : "border-[#E8EBF1] bg-[#F8F9FC] text-[#788397]"
                )}
              >
                {done ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : active ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : null}
                {step.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Independent 4-retailer live status grid */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {RETAILER_IDS.map((id) => {
          const item = retailers[id];
          const meta = RETAILER_META[id];
          const isWorking =
            item.state === "searching" ||
            item.state === "extracting" ||
            item.state === "verifying";

          return (
            <div
              key={id}
              className={cn(
                "flex flex-col justify-between rounded-xl border p-3.5 transition-colors",
                item.state === "completed"
                  ? "border-[#159B72]/25 bg-[#159B72]/[0.03]"
                  : item.state === "blocked"
                    ? "border-amber-200 bg-amber-50/50"
                    : item.state === "failed"
                      ? "border-red-200 bg-red-50/40"
                      : isWorking
                        ? "border-[#625BEE]/30 bg-[#625BEE]/[0.03]"
                        : "border-[#E8EBF1] bg-[#F8F9FC]/60"
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RetailerLogo retailer={id} size="sm" />
                    <span className="text-xs font-semibold text-[#172033]">
                      {meta.shortLabel}
                    </span>
                  </div>
                  {isWorking && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#625BEE]" />
                  )}
                  {item.state === "completed" && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#159B72]" />
                  )}
                  {item.state === "blocked" && (
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                  )}
                  {item.state === "failed" && (
                    <XCircle className="h-3.5 w-3.5 text-red-600" />
                  )}
                  {item.state === "queued" && (
                    <AlertTriangle className="h-3.5 w-3.5 text-[#788397]/50" />
                  )}
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[#788397]">
                  {item.message}
                </p>
              </div>

              {item.streamingUrl && (
                <a
                  href={item.streamingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#625BEE] hover:underline"
                >
                  <span>Watch TinyFish Browser</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}
