import { NextResponse } from "next/server";
import { OsmServiceError, searchPlacesWithOsm } from "@/lib/osmServer";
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
  const { searchParams } = new URL(request.url);
  const city = (searchParams.get("city") ?? "").trim();
  const rawCategory = (searchParams.get("category") ?? "all") as
    | PlaceCategory
    | "all";
  const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "all";

  if (city.length < 2 || city.length > 80) {
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        message: "Enter a city or destination (at least 2 characters) to search OpenStreetMap.",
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
      attribution: "© OpenStreetMap contributors",
    });
  } catch (err) {
    if (err instanceof OsmServiceError) {
      return NextResponse.json(
        {
          ok: false,
          fallback: true,
          reason: err.kind,
          message: `${err.message} Showing sample catalog below.`,
        },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        message:
          err instanceof Error && err.message.includes("Could not locate")
            ? `${err.message} Showing sample catalog below.`
            : "OpenStreetMap Overpass/Nominatim is temporarily busy or unreachable. Showing sample catalog below.",
      },
      { status: 503 }
    );
  }
}
