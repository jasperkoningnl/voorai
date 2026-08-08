import { NextResponse } from "next/server";
import { scan } from "@/lib/scan";
import { FetchRejected } from "@/lib/safe-fetch";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

/**
 * Best-effort rate limiting. Serverless instances do not share memory, so this
 * caps a single hot instance rather than the deployment as a whole — enough to
 * blunt an accidental loop, not a substitute for a real limiter.
 */
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 12;
const hits = new Map<string, number[]>();

function rateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);

  if (hits.size > 2000) {
    for (const [k, times] of hits) {
      if (times.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
    }
  }

  return recent.length > MAX_PER_WINDOW;
}

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";

  if (rateLimited(ip)) {
    return NextResponse.json(
      { error: "Te veel scans achter elkaar. Probeer het over een minuutje opnieuw." },
      { status: 429 },
    );
  }

  let url: unknown;
  try {
    ({ url } = await request.json());
  } catch {
    return NextResponse.json({ error: "Ongeldige aanvraag." }, { status: 400 });
  }

  if (typeof url !== "string" || url.length === 0 || url.length > 2000) {
    return NextResponse.json({ error: "Geef een URL op." }, { status: 400 });
  }

  try {
    const report = await scan(url);
    return NextResponse.json(report, {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    if (error instanceof FetchRejected) {
      const status = error.code === "blocked_host" || error.code === "invalid_url" ? 400 : 502;
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error("scan failed", error);
    return NextResponse.json(
      { error: "Er ging iets mis bij het scannen van deze site." },
      { status: 500 },
    );
  }
}
