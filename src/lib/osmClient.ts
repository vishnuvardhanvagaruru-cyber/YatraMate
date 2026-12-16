import type { Place, PlaceCategory } from "@/types/travel";

export interface OsmPlacesSearchSuccess {
  ok: true;
  cityDisplayName: string;
  places: Place[];
  cached: boolean;
  retrievedAt: string | null;
}

export interface OsmPlacesSearchFailure {
  ok: false;
  message: string;
  reason?: string;
  statusCode?: number;
}

export type OsmPlacesSearchResponse =
  | OsmPlacesSearchSuccess
  | OsmPlacesSearchFailure;

export const OSM_CATEGORY_OPTIONS: Array<{
  value: PlaceCategory | "all";
  label: string;
}> = [
  { value: "all", label: "All Categories" },
  { value: "attraction", label: "Attractions" },
  { value: "food", label: "Food & Cafes" },
  { value: "hotel", label: "Hotels & Stays" },
  { value: "temple", label: "Temples" },
  { value: "transport", label: "Transport Hubs" },
  { value: "shopping", label: "Markets & Shops" },
];

export async function fetchOsmPlacesClient(
  city: string,
  category: PlaceCategory | "all",
  options?: { stripSampleCatalogNote?: boolean }
): Promise<OsmPlacesSearchResponse> {
  const cleanedCity = city.trim();
  if (cleanedCity.length < 2) {
    return {
      ok: false,
      message: "Enter at least 2 characters for a city or destination before searching.",
    };
  }

  try {
    const params = new URLSearchParams({
      city: cleanedCity,
      category,
    });
    const res = await fetch(`/api/osm/places?${params.toString()}`);
    const data = (await res.json()) as
      | {
          ok: true;
          cityDisplayName: string;
          places: Place[];
          cached?: boolean;
          retrievedAt?: string;
        }
      | {
          ok: false;
          reason?: string;
          message?: string;
        };

    if (!res.ok || !data.ok) {
      let msg =
        (!data.ok && data.message) ||
        "Live Geoapify / OpenStreetMap search is temporarily unavailable. Check your connection and retry.";
      if (options?.stripSampleCatalogNote) {
        msg = msg.replace(/\s*Showing sample catalog below\./i, "").trim();
      }
      return {
        ok: false,
        message: msg,
        reason: !data.ok ? data.reason : undefined,
        statusCode: res.status,
      };
    }

    return {
      ok: true,
      cityDisplayName: data.cityDisplayName,
      places: Array.isArray(data.places) ? data.places : [],
      cached: Boolean(data.cached),
      retrievedAt: data.retrievedAt ?? null,
    };
  } catch {
    return {
      ok: false,
      reason: "network",
      message:
        "Could not reach the Geoapify / OpenStreetMap places service. Please retry in a moment.",
    };
  }
}

export function formatOsmRetrievedLabel(
  cached: boolean,
  retrievedAt: string
): string {
  const formattedTime = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(retrievedAt));

  return `${cached ? "Cached result" : "Live result"} · retrieved ${formattedTime}`;
}
