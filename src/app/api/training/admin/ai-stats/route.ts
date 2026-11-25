import { NextResponse, type NextRequest } from "next/server";
import { loadAiStats } from "@/features/training/aiStats";
import { getTrainingUser } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/** AI quality and cost for the owner's admin console; everyone else gets a 404, like the rest of the console. */
export async function GET(request: NextRequest) {
  const user = await getTrainingUser(request);
  if (!user?.owner) return NextResponse.json({ ok: false, message: "Not found." }, { status: 404 });
  const days = request.nextUrl.searchParams.get("days") === "30" ? 30 : 7;
  const userId = request.nextUrl.searchParams.get("userId") ?? undefined;
  return NextResponse.json({ ok: true, stats: await loadAiStats(days, userId) }, { headers: { "Cache-Control": "no-store" } });
}
