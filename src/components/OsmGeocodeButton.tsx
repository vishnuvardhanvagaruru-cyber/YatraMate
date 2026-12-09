"use client";

import { useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import type { Coordinates } from "@/types/travel";

interface OsmGeocodeButtonProps {
  queryText: string;
  destinationHint: string;
  onResolved: (result: {
    displayName: string;
    coordinates: Coordinates;
  }) => void;
  onError: (message: string) => void;
}

export function OsmGeocodeButton({
  queryText,
  destinationHint,
  onResolved,
  onError,
}: OsmGeocodeButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleGeocode = async () => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      onError("Enter a place or activity name before locating it on the map.");
      return;
    }

    const fullQuery = destinationHint.trim()
      ? `${trimmed}, ${destinationHint.trim()}`
      : trimmed;

    setLoading(true);
    try {
      const params = new URLSearchParams({ q: fullQuery });
      const res = await fetch(`/api/osm/geocode?${params.toString()}`);
      const data = (await res.json()) as
        | {
            ok: true;
            result: { displayName: string; lat: number; lng: number };
          }
        | {
            ok: false;
            message?: string;
          };

      if (!res.ok || !data.ok) {
        onError(
          (!data.ok && data.message) ||
            "Could not match that stop on OpenStreetMap. You can still add it without coordinates."
        );
        return;
      }

      onResolved({
        displayName: data.result.displayName,
        coordinates: {
          lat: data.result.lat,
          lng: data.result.lng,
        },
      });
    } catch {
      onError(
        "OpenStreetMap geocoding is unreachable right now. You can still save the custom stop."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      disabled={loading}
      onClick={() => void handleGeocode()}
      title="Locate stop coordinates with OpenStreetMap Nominatim"
      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-60"
    >
      {loading ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Locating...
        </>
      ) : (
        <>
          <MapPin className="h-3.5 w-3.5 text-teal-700" />
          Locate on Map (OSM)
        </>
      )}
    </button>
  );
}
