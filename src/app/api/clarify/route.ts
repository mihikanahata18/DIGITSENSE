import { NextRequest, NextResponse } from "next/server";
import { runQueryUnderstandingAgent } from "@/agents/agent1-query";
import type { SearchInput } from "@/types/dealsense";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<SearchInput>;
    if (!body.query || !body.query.trim()) {
      return NextResponse.json(
        { error: "Product name or search query is required." },
        { status: 400 }
      );
    }

    const spec = await runQueryUnderstandingAgent({
      query: body.query,
      ram: body.ram,
      storage: body.storage,
      colour: body.colour,
      pincode: body.pincode,
      bank: body.bank,
      card_type: body.card_type,
      budget: body.budget ?? null,
      skip_clarification: body.skip_clarification ?? false,
    });

    return NextResponse.json({ spec });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to parse product query",
      },
      { status: 500 }
    );
  }
}
