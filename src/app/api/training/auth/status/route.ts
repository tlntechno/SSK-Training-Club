import { NextResponse, type NextRequest } from "next/server";
import { isTrainingSessionValid, trainingAuthConfigured } from "@/features/training/serverAuth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return NextResponse.json({
    ok: true,
    configured: trainingAuthConfigured(),
    authenticated: isTrainingSessionValid(request)
  });
}
