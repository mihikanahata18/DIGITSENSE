import { NextResponse } from "next/server";
import { getLlmMode } from "@/lib/llm";
import { isSupabaseConfigured } from "@/lib/store";
import { isTinyFishConfigured } from "@/lib/tinyfish";
import { formatIST } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    app: "DealSense",
    tinyfish_configured: isTinyFishConfigured(),
    llm_mode: getLlmMode(),
    supabase_configured: isSupabaseConfigured(),
    storage_mode: isSupabaseConfigured() ? "supabase" : "local_json",
    timestamp_ist: formatIST(),
  });
}
