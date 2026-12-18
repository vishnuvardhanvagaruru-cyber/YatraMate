import { NextResponse } from "next/server";
import { geocodeQueryWithOsm, OsmServiceError } from "@/lib/osmServer";
import {
  checkPerProcessRateLimit,
  getClientRateLimitKey,
  sanitizeSearchInput,
} from "@/lib/rateLimitServer";

export async function GET(request: Request) {
  const rate = checkPerProcessRateLimit(
    getClientRateLimitKey(request, "geocode"),
    { maxRequests: 25, windowMs: 60_000 }
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        reason: "rate_limit",
        message: "Too many map lookup requests. Please wait a moment and retry.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const query = sanitizeSearchInput(searchParams.get("q") ?? "", 120);

  if (!query) {
    return NextResponse.json(
      {
        ok: false,
        reason: "invalid_query",
        message: "Enter between 2 and 120 valid characters to locate a place.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await geocodeQueryWithOsm(query);
    if (!result) {
      return NextResponse.json({
        ok: false,
        reason: "no_match",
        message: `No matching coordinates found for "${query}". You can still save the stop without map coordinates.`,
      });
    }

    return NextResponse.json({
      ok: true,
      result,
      attribution:
        result.provider === "photon"
          ? "Geocoded via Photon · © OpenStreetMap contributors"
          : "© OpenStreetMap contributors",
    });
  } catch (err) {
    if (err instanceof OsmServiceError) {
      return NextResponse.json(
        {
          ok: false,
          reason: err.kind,
          message: err.message,
          ...(err.upstreamStatus ? { upstreamStatus: err.upstreamStatus } : {}),
        },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        reason: "unknown",
        message:
          "OpenStreetMap geocoding failed unexpectedly. You can still save your stop normally.",
      },
      { status: 503 }
    );
  }
}
