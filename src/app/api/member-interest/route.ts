import { NextResponse, type NextRequest } from "next/server";
import { sendMemberInterest, type MemberInterestPayload } from "@/lib/mail";

export const runtime = "nodejs";

const rateLimit = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 5;

type IncomingPayload = Partial<MemberInterestPayload> & {
  gdpr?: boolean;
  company?: string;
};

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function clientIp(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const current = rateLimit.get(key);

  if (!current || current.resetAt < now) {
    rateLimit.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }

  if (current.count >= MAX_REQUESTS) {
    return false;
  }

  current.count += 1;
  return true;
}

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: NextRequest) {
  if (!checkRateLimit(clientIp(request))) {
    return NextResponse.json(
      { ok: false, message: "För många försök just nu. Vänta en stund och försök igen." },
      { status: 429 }
    );
  }

  let body: IncomingPayload;

  try {
    body = (await request.json()) as IncomingPayload;
  } catch {
    return NextResponse.json({ ok: false, message: "Ogiltig förfrågan." }, { status: 400 });
  }

  if (clean(body.company)) {
    return NextResponse.json({ ok: true, message: "Tack, vi återkommer snart." });
  }

  const payload: MemberInterestPayload = {
    firstName: clean(body.firstName),
    lastName: clean(body.lastName),
    email: clean(body.email),
    phone: clean(body.phone),
    message: clean(body.message)
  };

  if (!payload.firstName || !payload.lastName || !payload.email || !payload.phone) {
    return NextResponse.json({ ok: false, message: "Fyll i namn, e-post och telefon." }, { status: 400 });
  }

  if (!isEmail(payload.email)) {
    return NextResponse.json({ ok: false, message: "Ange en giltig e-postadress." }, { status: 400 });
  }

  if (body.gdpr !== true) {
    return NextResponse.json({ ok: false, message: "Du behöver godkänna personuppgiftshanteringen." }, { status: 400 });
  }

  const result = await sendMemberInterest(payload);

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Vi kunde inte skicka formuläret just nu. Mejla gärna gym@sodertaljesk.se eller ring 08 550 122 00."
      },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true, message: "Tack! Vi kontaktar dig för ett personligt upplägg." });
}
