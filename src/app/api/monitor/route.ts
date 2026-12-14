import { NextRequest, NextResponse } from "next/server";
import { createTinyFishPriceMonitor } from "@/lib/tinyfish";
import { isValidHttpUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      url?: string;
      productName?: string;
      retailerLabel?: string;
    };

    if (!isValidHttpUrl(body.url)) {
      return NextResponse.json(
        { error: "Valid verified product URL is required to watch price." },
        { status: 400 }
      );
    }

    const outcome = await createTinyFishPriceMonitor({
      url: body.url,
      name: `DealSense: ${body.productName ?? "Gadget"} (${body.retailerLabel ?? "Retailer"})`,
      purpose: `Monitor selling price and stock availability changes for ${body.productName ?? "this product"}.`,
      scheduleCron: "0 */6 * * *",
    });

    if (!outcome.ok) {
      return NextResponse.json(
        { error: outcome.error ?? "Failed to create TinyMonitor alert." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      ok: true,
      monitor_id: outcome.monitorId,
      schedule: "Every 6 hours",
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to configure price monitor",
      },
      { status: 500 }
    );
  }
}
