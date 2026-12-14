import { NextRequest } from "next/server";
import { executeDealSensePipeline } from "@/agents/orchestrator";
import { formatIST } from "@/lib/utils";
import type { AgentStreamEvent, SearchInput } from "@/types/dealsense";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  let body: Partial<SearchInput>;
  try {
    body = (await req.json()) as Partial<SearchInput>;
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid JSON request body." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!body.query || !body.query.trim()) {
    return new Response(
      JSON.stringify({ error: "Product name or search query is required." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const input: SearchInput = {
    query: body.query.trim(),
    ram: body.ram,
    storage: body.storage,
    colour: body.colour,
    pincode: body.pincode,
    bank: body.bank,
    card_type: body.card_type,
    budget: body.budget ?? null,
    skip_clarification: body.skip_clarification ?? false,
  };

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const sendEvent = (event: AgentStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
          );
        } catch {
          closed = true;
        }
      };

      try {
        await executeDealSensePipeline(input, sendEvent);
      } catch (err: unknown) {
        sendEvent({
          type: "error",
          message:
            err instanceof Error
              ? err.message
              : "Unexpected pipeline execution failure.",
          timestamp_ist: formatIST(),
        });
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
