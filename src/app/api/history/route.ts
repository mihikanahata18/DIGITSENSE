import { NextRequest, NextResponse } from "next/server";
import { deleteHistoryEntry, listSearchHistory } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const history = await listSearchHistory();
    return NextResponse.json({ history });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load search history",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing history id" }, { status: 400 });
  }
  await deleteHistoryEntry(id);
  return NextResponse.json({ ok: true });
}
