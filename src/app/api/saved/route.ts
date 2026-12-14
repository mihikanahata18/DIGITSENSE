import { NextRequest, NextResponse } from "next/server";
import {
  listSavedProducts,
  removeSavedProduct,
  saveProductRecord,
} from "@/lib/store";
import type { CanonicalProductSpec, RetailerId } from "@/types/dealsense";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const saved = await listSavedProducts();
    return NextResponse.json({ saved });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load saved products",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      canonical_label: string;
      spec: CanonicalProductSpec;
      best_retailer: RetailerId | null;
      best_effective_price: number | null;
      best_product_url: string | null;
      last_search_run_id: string | null;
      last_retrieved_at_ist: string;
    };

    if (!body.canonical_label || !body.spec) {
      return NextResponse.json(
        { error: "canonical_label and spec are required" },
        { status: 400 }
      );
    }

    const record = await saveProductRecord(body);
    return NextResponse.json({ saved: record });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to save product",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing saved id" }, { status: 400 });
  }
  await removeSavedProduct(id);
  return NextResponse.json({ ok: true });
}
