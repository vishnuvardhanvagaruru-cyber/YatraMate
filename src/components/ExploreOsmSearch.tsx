"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bookmark,
  CalendarPlus,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useYatraMate } from "@/components/YatraMateProvider";
import { CATEGORY_META } from "@/data/mockData";
import { formatInr } from "@/lib/date";
import { openDirectionsWithPermission } from "@/lib/maps";
import { addPlaceToTripDay, isPlaceInDay } from "@/lib/trips";
import type { Place, PlaceCategory, Trip } from "@/types/travel";

interface ExploreOsmSearchProps {
  targetTrip: Trip | null;
  effectiveDay: number;
  savedPlaceIds: string[];
  onToggleSavePlace: (placeId: string) => Promise<{ ok: boolean; message?: string }>;
  onSaveTrip: (trip: Trip) => Promise<{ ok: boolean; conflict?: boolean; message: string }>;
  onNotify: (msg: { tone: "success" | "warning" | "info"; text: string }) => void;
}

const OSM_CATEGORIES: Array<{ value: PlaceCategory | "all"; label: string }> = [
  { value: "all", label: "All Categories" },
  { value: "attraction", label: "Attractions" },
  { value: "food", label: "Food & Cafes" },
  { value: "hotel", label: "Stays & Hotels" },
  { value: "temple", label: "Temples" },
  { value: "transport", label: "Transport Hubs" },
  { value: "shopping", label: "Markets & Shops" },
];

export function ExploreOsmSearch({
  targetTrip,
  effectiveDay,
  savedPlaceIds,
  onToggleSavePlace,
  onSaveTrip,
  onNotify,
}: ExploreOsmSearchProps) {
  const { travelPreferences: preferences } = useYatraMate();

  const [cityInput, setCityInput] = useState(
    () => targetTrip?.destination ?? ""
  );
  const [osmCategory, setOsmCategory] = useState<PlaceCategory | "all">("all");
  const [loading, setLoading] = useState(false);
  const [cityDisplayName, setCityDisplayName] = useState<string | null>(null);
  const [results, setResults] = useState<Place[] | null>(null);
  const [retrievalMeta, setRetrievalMeta] = useState<{
    cached: boolean;
    retrievedAt: string;
  } | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const targetDayObj = targetTrip
    ? targetTrip.itinerary.find((d) => d.dayNumber === effectiveDay) ??
      targetTrip.itinerary[0] ??
      null
    : null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const city = cityInput.trim();
    if (!city) {
      setErrorNote("Enter a city or town in India (for example, Jaipur, Kochi, or Varanasi).");
      return;
    }

    setLoading(true);
    setErrorNote(null);

    try {
      const params = new URLSearchParams({
        city,
        category: osmCategory,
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
            fallback?: boolean;
            message?: string;
          };

      if (!res.ok || !data.ok) {
        setResults(null);
        setCityDisplayName(null);
        setRetrievalMeta(null);
        setErrorNote(
          !data.ok && data.message
            ? `${data.message} Browse the local sample catalog below.`
            : "Live OpenStreetMap search is temporarily unavailable. Browse the local sample catalog below."
        );
        return;
      }

      setCityDisplayName(data.cityDisplayName);
      setResults(data.places);
      setRetrievalMeta(
        data.retrievedAt
          ? {
              cached: Boolean(data.cached),
              retrievedAt: data.retrievedAt,
            }
          : null
      );
      if (data.places.length === 0) {
        setErrorNote(
          `No mapped OpenStreetMap results returned for ${data.cityDisplayName} in this category. Try "All Categories" or browse the sample catalog below.`
        );
      }
    } catch {
      setResults(null);
      setCityDisplayName(null);
      setRetrievalMeta(null);
      setErrorNote(
        "Could not reach the OpenStreetMap search endpoint. Browse the local sample catalog below."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDirections = async (place: Place) => {
    const res = await openDirectionsWithPermission({
      placeName: place.name,
      destination: place.destination,
      address: place.address,
      coordinates: place.coordinates,
    });
    onNotify({ tone: "info", text: res.message });
  };

  const handleAddToDay = async (place: Place) => {
    if (!targetTrip) {
      onNotify({
        tone: "warning",
        text: "Create or save a trip in the Trip Planner first before adding places.",
      });
      return;
    }

    const added = addPlaceToTripDay(targetTrip, effectiveDay, place);
    if (!added.added) {
      onNotify({ tone: "warning", text: added.message });
      return;
    }

    setBusyId(place.id);
    const saveRes = await onSaveTrip(added.trip);
    setBusyId(null);

    if (!saveRes.ok) {
      onNotify({
        tone: "warning",
        text: saveRes.conflict
          ? `${saveRes.message} Target trip refreshed to the latest cloud version.`
          : saveRes.message,
      });
      return;
    }

    onNotify({
      tone: "success",
      text: `Added "${place.name}" to ${targetTrip.destination} — Day ${effectiveDay}.`,
    });
  };

  return (
    <section className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-stone-900 sm:text-lg">
              Live Place Search (OpenStreetMap)
            </h2>
            <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
              User-Triggered Live Data
            </span>
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Search real mapped places around any city using OpenStreetMap
            (Nominatim + Overpass). Searches run only when you click Search.
          </p>
        </div>

        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
        >
          © OpenStreetMap contributors
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {/* Active travel preference summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-stone-700">
          <SlidersHorizontal className="h-3.5 w-3.5 text-teal-700" />
          <span className="font-semibold text-stone-900">Your Profile Preferences:</span>
          <span>{preferences.travelStyle} pace</span>
          <span>·</span>
          <span>{preferences.budgetPreference}</span>
          <span>·</span>
          <span>{preferences.foodPreference}</span>
          {preferences.interests.length > 0 && (
            <>
              <span>·</span>
              <span>Interests: {preferences.interests.join(", ")}</span>
            </>
          )}
        </div>
        <Link
          href="/profile"
          className="font-semibold text-teal-700 hover:text-teal-800"
        >
          Edit in Profile
        </Link>
      </div>

      <form onSubmit={handleSearch} className="grid gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-5">
          <label htmlFor="osm-city-input" className="sr-only">
            City or town in India
          </label>
          <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
          <input
            id="osm-city-input"
            type="text"
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
            placeholder="Enter city (e.g., Jaipur, Udaipur, Munnar)"
            className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <div className="sm:col-span-4">
          <label htmlFor="osm-category-select" className="sr-only">
            OpenStreetMap category
          </label>
          <select
            id="osm-category-select"
            value={osmCategory}
            onChange={(e) =>
              setOsmCategory(e.target.value as PlaceCategory | "all")
            }
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900"
          >
            {OSM_CATEGORIES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                Search Live (OSM)
              </>
            )}
          </button>
        </div>
      </form>

      {errorNote && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900"
        >
          {errorNote}
        </div>
      )}

      {results && results.length > 0 && (
        <div className="space-y-3 border-t border-stone-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-stone-800">
                Showing {results.length} live OpenStreetMap places near{" "}
                {cityDisplayName}
              </p>
              {retrievalMeta && (
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700">
                  {retrievalMeta.cached ? "Cached result" : "Live result"} ·
                  retrieved{" "}
                  {new Intl.DateTimeFormat("en-IN", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(new Date(retrievalMeta.retrievedAt))}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setResults(null);
                setCityDisplayName(null);
                setRetrievalMeta(null);
                setErrorNote(null);
              }}
              className="font-semibold text-teal-700 hover:text-teal-800"
            >
              Clear live results
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {results.map((place) => {
              const meta = CATEGORY_META[place.category];
              const isSaved = savedPlaceIds.includes(place.id);
              const alreadyInDay = targetDayObj
                ? isPlaceInDay(targetDayObj, place)
                : false;

              return (
                <article
                  key={place.id}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-stone-50/50 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <button
                        type="button"
                        aria-label={
                          isSaved
                            ? `Remove ${place.name} from saved places`
                            : `Save ${place.name}`
                        }
                        onClick={() =>
                          void onToggleSavePlace(place.id).then((res) => {
                            if (!res.ok && res.message) {
                              onNotify({ tone: "warning", text: res.message });
                            }
                          })
                        }
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                          isSaved
                            ? "border-teal-600 bg-teal-50 text-teal-700"
                            : "border-stone-200 bg-white text-stone-500 hover:text-stone-900"
                        }`}
                      >
                        <Bookmark
                          className={`h-3.5 w-3.5 ${isSaved ? "fill-current" : ""}`}
                        />
                      </button>
                    </div>

                    <h3 className="mt-2.5 text-sm font-bold text-stone-900">
                      {place.name}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-stone-500">
                      {place.address || place.destination}
                    </p>
                    <p className="mt-1.5 text-xs text-stone-600">
                      {place.description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] text-stone-700">
                      <span className="rounded-lg bg-white px-2 py-0.5 font-medium ring-1 ring-stone-200">
                        {place.priceNote ??
                          (place.estimatedCostInr === 0
                            ? "Free"
                            : formatInr(place.estimatedCostInr))}
                      </span>
                      <span className="rounded-lg bg-white px-2 py-0.5 text-stone-600 ring-1 ring-stone-200">
                        {place.durationLabel}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/70 pt-3">
                    <button
                      type="button"
                      onClick={() => void handleDirections(place)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                    >
                      <Navigation className="h-3.5 w-3.5 text-teal-700" />
                      Directions
                    </button>

                    <button
                      type="button"
                      disabled={
                        !targetTrip || alreadyInDay || busyId === place.id
                      }
                      onClick={() => void handleAddToDay(place)}
                      className={`inline-flex min-h-8 items-center gap-1 rounded-xl px-3 py-1 text-xs font-semibold transition ${
                        !targetTrip || alreadyInDay
                          ? "cursor-not-allowed bg-stone-200/70 text-stone-600"
                          : "bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60"
                      }`}
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      {alreadyInDay
                        ? `In Day ${effectiveDay}`
                        : busyId === place.id
                        ? "Adding..."
                        : `Add to Day ${effectiveDay}`}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
