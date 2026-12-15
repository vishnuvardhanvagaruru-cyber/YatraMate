"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Bookmark,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
} from "lucide-react";
import { CATEGORY_META } from "@/data/mockData";
import {
  fetchOsmPlacesClient,
  formatOsmRetrievedLabel,
  OSM_CATEGORY_OPTIONS,
} from "@/lib/osmClient";
import { isPlaceInDay } from "@/lib/trips";
import type { ItineraryDay, Place, PlaceCategory } from "@/types/travel";

interface OsmPlacesSuggestionsPanelProps {
  title: string;
  subtitle: string;
  defaultDestination: string;
  savedPlaceIds: string[];
  onToggleSavePlace: (placeId: string) => Promise<void>;
  onDirections: (place: Place) => Promise<void>;
  activeDay?: ItineraryDay | null;
  onAddPlaceToDay?: (place: Place) => void;
  rightHeaderSlot?: React.ReactNode;
  layout?: "grid" | "list";
  wrapperClassName?: string;
}

export function OsmPlacesSuggestionsPanel({
  title,
  subtitle,
  defaultDestination,
  savedPlaceIds,
  onToggleSavePlace,
  onDirections,
  activeDay,
  onAddPlaceToDay,
  rightHeaderSlot,
  layout = "grid",
  wrapperClassName = "space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6",
}: OsmPlacesSuggestionsPanelProps) {
  const [cityOverride, setCityOverride] = useState<string | null>(null);
  const cityInput = cityOverride ?? defaultDestination;

  const [categoryFilter, setCategoryFilter] = useState<PlaceCategory | "all">(
    "all"
  );
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const [loading, setLoading] = useState(false);
  const [lastQuery, setLastQuery] = useState<{
    city: string;
    category: PlaceCategory | "all";
  } | null>(null);
  const [cityDisplayName, setCityDisplayName] = useState<string | null>(null);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [retrievalMeta, setRetrievalMeta] = useState<{
    cached: boolean;
    retrievedAt: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyDirectionsId, setBusyDirectionsId] = useState<string | null>(null);

  const runSearch = async (
    targetCity?: string,
    targetCategory?: PlaceCategory | "all"
  ) => {
    const city = (targetCity ?? cityInput).trim();
    const cat = targetCategory ?? categoryFilter;

    if (city.length < 2) {
      setErrorMessage(
        "Enter a destination city (at least 2 characters) before searching OpenStreetMap."
      );
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setLastQuery({ city, category: cat });

    const res = await fetchOsmPlacesClient(city, cat, {
      stripSampleCatalogNote: true,
    });

    setLoading(false);

    if (!res.ok) {
      setPlaces(null);
      setCityDisplayName(null);
      setRetrievalMeta(null);
      setErrorMessage(res.message);
      return;
    }

    setCityDisplayName(res.cityDisplayName);
    setPlaces(res.places);
    setRetrievalMeta(
      res.retrievedAt
        ? { cached: res.cached, retrievedAt: res.retrievedAt }
        : null
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  const visiblePlaces = useMemo(() => {
    if (!places) return [];
    if (!showSavedOnly) return places;
    return places.filter((p) => savedPlaceIds.includes(p.id));
  }, [places, savedPlaceIds, showSavedOnly]);

  const handleDirectionsTap = async (place: Place) => {
    setBusyDirectionsId(place.id);
    await onDirections(place);
    setBusyDirectionsId(null);
  };

  return (
    <section className={wrapperClassName}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-stone-900 sm:text-lg">
              {title}
            </h2>
            <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
              Live OpenStreetMap Search
            </span>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">{subtitle}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <a
              href="https://www.geoapify.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
            >
              Powered by Geoapify
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
            >
              © OpenStreetMap contributors
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {rightHeaderSlot}
      </div>

      {/* Explicit user-triggered search controls */}
      <form onSubmit={handleSubmit} className="grid gap-2.5 sm:grid-cols-12">
        <div className="relative sm:col-span-5">
          <label className="sr-only" htmlFor={`osm-dest-${layout}`}>
            Destination city for live OpenStreetMap places
          </label>
          <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
          <input
            id={`osm-dest-${layout}`}
            type="text"
            value={cityInput}
            onChange={(e) => setCityOverride(e.target.value)}
            placeholder="Destination (e.g., Jaipur, Varanasi)"
            className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-9 pr-3 text-xs text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <div className="sm:col-span-4">
          <label className="sr-only" htmlFor={`osm-cat-${layout}`}>
            Place category
          </label>
          <select
            id={`osm-cat-${layout}`}
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as PlaceCategory | "all")
            }
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800"
          >
            {OSM_CATEGORY_OPTIONS.map((opt) => (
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
            className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Search className="h-3.5 w-3.5" />
                Search Live (OSM)
              </>
            )}
          </button>
        </div>
      </form>

      {/* Filter returned live results by Saved Only */}
      {places && places.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-stone-600">
            <span className="font-semibold text-stone-800">
              {visiblePlaces.length} live OSM places near {cityDisplayName}
            </span>
            {retrievalMeta && (
              <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700">
                {formatOsmRetrievedLabel(
                  retrievalMeta.cached,
                  retrievalMeta.retrievedAt
                )}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={showSavedOnly}
              onClick={() => setShowSavedOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                showSavedOnly
                  ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              <Bookmark className="h-3 w-3" />
              Saved Only
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaces(null);
                setCityDisplayName(null);
                setRetrievalMeta(null);
                setErrorMessage(null);
              }}
              className="text-[11px] font-semibold text-teal-700 hover:text-teal-800"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Error State with Retry */}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-950 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
            <span>{errorMessage}</span>
          </div>
          {lastQuery && (
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void runSearch(lastQuery.city, lastQuery.category)
              }
              className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-xl bg-rose-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-900 disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Search
            </button>
          )}
        </div>
      )}

      {/* Prompt State before explicit user search */}
      {!errorMessage && places === null && (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/50 p-6 text-center text-xs text-stone-600">
          <p className="font-semibold text-stone-800">
            Search OpenStreetMap for real places when ready
          </p>
          <p className="mt-1 text-stone-500">
            Click <strong>Search Live (OSM)</strong> above to load live places
            from OpenStreetMap. No static sample places are substituted here.
          </p>
        </div>
      )}

      {/* Empty State when OSM returned 0 matches */}
      {!errorMessage && places !== null && places.length === 0 && (
        <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-stone-300 bg-stone-50/50 p-6 text-center text-xs text-stone-600">
          <p className="font-semibold text-stone-800">
            No OpenStreetMap places returned near{" "}
            {cityDisplayName || lastQuery?.city} in this category.
          </p>
          <p className="text-stone-500">
            Try switching category to All Categories or adjusting the destination
            spelling, then retry.
          </p>
          {lastQuery && (
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void runSearch(lastQuery.city, lastQuery.category)
              }
              className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 font-semibold text-stone-700 hover:bg-stone-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Search
            </button>
          )}
        </div>
      )}

      {/* Empty Saved-only filter state */}
      {!errorMessage &&
        places !== null &&
        places.length > 0 &&
        visiblePlaces.length === 0 && (
          <p className="rounded-2xl border border-dashed border-stone-200 p-5 text-center text-xs text-stone-500">
            None of the {places.length} returned OpenStreetMap places are
            bookmarked yet. Turn off <strong>Saved Only</strong> to see all live
            results.
          </p>
        )}

      {/* Live OSM Result Cards */}
      {!errorMessage && visiblePlaces.length > 0 && (
        <div
          className={
            layout === "grid"
              ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
              : "max-h-[32rem] space-y-3 overflow-y-auto pr-1"
          }
        >
          {visiblePlaces.map((place) => {
            const isSaved = savedPlaceIds.includes(place.id);
            const meta = CATEGORY_META[place.category];
            const alreadyInDay = activeDay
              ? isPlaceInDay(activeDay, place)
              : false;

            return (
              <article
                key={place.id}
                className="flex flex-col justify-between rounded-2xl border border-stone-200 p-4 transition hover:border-stone-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-[11px] font-medium text-stone-500">
                        {place.destination}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onToggleSavePlace(place.id)}
                      aria-label={isSaved ? `Unsave ${place.name}` : `Save ${place.name}`}
                      className={`inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                        isSaved
                          ? "bg-teal-50 text-teal-800 ring-1 ring-teal-200"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                      }`}
                    >
                      <Bookmark
                        className={`h-3.5 w-3.5 ${isSaved ? "fill-teal-700" : ""}`}
                      />
                      {isSaved ? "Saved" : "Save"}
                    </button>
                  </div>

                  <h3 className="mt-2.5 text-sm font-bold text-stone-900">
                    {place.name}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-stone-500">
                    {place.address || place.destination}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                    {place.description}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 text-[11px] text-stone-600">
                  <span className="font-medium text-stone-700">
                    {place.priceNote ?? "Check locally (OSM)"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDirectionsTap(place)}
                      disabled={busyDirectionsId === place.id}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                    >
                      <Navigation className="h-3 w-3 text-teal-700" />
                      {busyDirectionsId === place.id
                        ? "Opening..."
                        : layout === "grid"
                        ? "Directions"
                        : "Map"}
                    </button>

                    {onAddPlaceToDay && activeDay && (
                      <button
                        type="button"
                        disabled={alreadyInDay}
                        onClick={() => onAddPlaceToDay(place)}
                        className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          alreadyInDay
                            ? "cursor-not-allowed bg-stone-100 text-stone-600 ring-1 ring-stone-200"
                            : "bg-teal-700 text-white hover:bg-teal-800"
                        }`}
                      >
                        {alreadyInDay
                          ? `In Day ${activeDay.dayNumber}`
                          : `+ Day ${activeDay.dayNumber}`}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
