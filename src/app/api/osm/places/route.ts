import { NextResponse } from "next/server";
import { OsmServiceError, searchPlacesWithOsm } from "@/lib/osmServer";
import {
  checkPerProcessRateLimit,
  getClientRateLimitKey,
  sanitizeSearchInput,
} from "@/lib/rateLimitServer";
import type { PlaceCategory } from "@/types/travel";

const ALLOWED_CATEGORIES = new Set<PlaceCategory | "all">([
  "all",
  "attraction",
  "food",
  "hotel",
  "temple",
  "transport",
  "shopping",
]);

export async function GET(request: Request) {
  const rate = checkPerProcessRateLimit(
    getClientRateLimitKey(request, "places"),
    { maxRequests: 20, windowMs: 60_000 }
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        reason: "rate_limit",
        message: "Too many place searches in a short period. Please wait a moment and retry.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const city = sanitizeSearchInput(searchParams.get("city") ?? "", 80);
  const rawCategory = (searchParams.get("category") ?? "all") as
    | PlaceCategory
    | "all";
  const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "all";

  if (!city) {
    return NextResponse.json(
      {
        ok: false,
        reason: "invalid_query",
        message: "Enter a city or destination (2–80 characters) to search places.",
      },
      { status: 400 }
    );
  }

  try {
    const data = await searchPlacesWithOsm(city, category);
    return NextResponse.json({
      ok: true,
      cityDisplayName: data.cityDisplayName,
      places: data.places,
      cached: data.cached,
      retrievedAt: data.retrievedAt,
      attribution: "Powered by Geoapify · © OpenStreetMap contributors",
    });
  } catch (err) {
    if (err instanceof OsmServiceError) {
      return NextResponse.json(
        {
          ok: false,
          reason: err.kind,
          message: err.message,
        },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        reason: "network",
        message: "Live place search failed unexpectedly. Please try again.",
      },
      { status: 503 }
    );
  }
}
