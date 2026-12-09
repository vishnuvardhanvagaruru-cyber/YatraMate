"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  Bookmark,
  CalendarPlus,
  Clock,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { openDirectionsWithPermission } from "@/lib/maps";
import { addPlaceToTripDay, isPlaceInDay } from "@/lib/trips";
import type { Place } from "@/types/travel";

interface LiveOsmCategoryViewProps {
  mode: "food" | "temple";
}

function formatOsmTagLabel(raw: string | undefined): string {
  if (!raw) return "Not available";
  return raw
    .split(/[;_]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(", ");
}

export function LiveOsmCategoryView({ mode }: LiveOsmCategoryViewProps) {
  const {
    trips,
    savedPlaceIds,
    travelPreferences,
    saveTrip,
    toggleSavePlace,
  } = useYatraMate();

  const isFood = mode === "food";

  const [selectedTripId, setSelectedTripId] = useState("");
  const [selectedDay, setSelectedDay] = useState(1);

  const targetTrip = useMemo(() => {
    if (selectedTripId) {
      const found = trips.find((t) => t.id === selectedTripId);
      if (found) return found;
    }
    return trips[0] ?? null;
  }, [selectedTripId, trips]);

  const effectiveDay = useMemo(() => {
    if (!targetTrip) return 1;
    return Math.min(Math.max(1, selectedDay), targetTrip.days);
  }, [selectedDay, targetTrip]);

  const targetDayObj = useMemo(() => {
    if (!targetTrip) return null;
    return (
      targetTrip.itinerary.find((d) => d.dayNumber === effectiveDay) ??
      targetTrip.itinerary[0] ??
      null
    );
  }, [effectiveDay, targetTrip]);

  const [destinationInputOverride, setDestinationInputOverride] = useState<
    string | null
  >(null);
  const destinationInput =
    destinationInputOverride ?? targetTrip?.destination ?? "";
  const [lastSearchedQuery, setLastSearchedQuery] = useState<string | null>(null);
  const [cityDisplayName, setCityDisplayName] = useState<string | null>(null);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [retrievalMeta, setRetrievalMeta] = useState<{
    cached: boolean;
    retrievedAt: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState<string | null>(null);
  const [filterOsmVegOnly, setFilterOsmVegOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "success" | "warning" | "info";
    text: string;
  } | null>(null);

  const prefersVegetarian =
    travelPreferences.foodPreference === "Vegetarian" ||
    travelPreferences.foodPreference === "Vegan-Friendly";

  const runLiveSearch = async (queryOverride?: string) => {
    const city = (queryOverride ?? destinationInput).trim();
    if (city.length < 2) {
      setErrorState(
        "Enter at least 2 characters for a city or destination before searching."
      );
      return;
    }

    setLoading(true);
    setErrorState(null);
    setStatusMessage(null);
    setLastSearchedQuery(city);

    try {
      const params = new URLSearchParams({
        city,
        category: mode,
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
            message?: string;
          };

      if (!res.ok || !data.ok) {
        const cleanMessage = (!data.ok && data.message ? data.message : "")
          .replace(/\s*Showing sample catalog below\./i, "")
          .trim();
        setPlaces(null);
        setCityDisplayName(null);
        setRetrievalMeta(null);
        setErrorState(
          cleanMessage ||
            "OpenStreetMap places search is temporarily unavailable. Check your connection and retry."
        );
        return;
      }

      setCityDisplayName(data.cityDisplayName);
      setPlaces(data.places);
      setRetrievalMeta(
        data.retrievedAt
          ? {
              cached: Boolean(data.cached),
              retrievedAt: data.retrievedAt,
            }
          : null
      );
    } catch {
      setPlaces(null);
      setCityDisplayName(null);
      setRetrievalMeta(null);
      setErrorState(
        "Could not reach the live OpenStreetMap places service. Please retry in a moment."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLiveSearch();
  };

  const visiblePlaces = useMemo(() => {
    if (!places) return [];
    if (!isFood || !filterOsmVegOnly) return places;
    return places.filter((p) => {
      const veg = p.osmMeta?.dietVegetarian?.toLowerCase() ?? "";
      const cuisine = p.osmMeta?.cuisine?.toLowerCase() ?? "";
      return (
        veg === "yes" ||
        veg === "only" ||
        cuisine.includes("vegetarian") ||
        cuisine.includes("vegan")
      );
    });
  }, [filterOsmVegOnly, isFood, places]);

  const handleDirections = async (place: Place) => {
    const res = await openDirectionsWithPermission({
      placeName: place.name,
      destination: place.destination,
      address: place.address,
      coordinates: place.coordinates,
    });
    setStatusMessage({ tone: "info", text: res.message });
  };

  const handleToggleSave = async (placeId: string) => {
    const res = await toggleSavePlace(placeId);
    if (!res.ok && res.message) {
      setStatusMessage({ tone: "warning", text: res.message });
    }
  };

  const handleAddToDay = async (place: Place) => {
    if (!targetTrip) {
      setStatusMessage({
        tone: "warning",
        text: `Create or save a trip in Trip Planner before adding a ${
          isFood ? "dining" : "temple"
        } stop.`,
      });
      return;
    }

    const added = addPlaceToTripDay(targetTrip, effectiveDay, place);
    if (!added.added) {
      setStatusMessage({ tone: "warning", text: added.message });
      return;
    }

    setBusyId(place.id);
    const res = await saveTrip(added.trip);
    setBusyId(null);

    if (!res.ok) {
      setStatusMessage({
        tone: "warning",
        text: res.conflict
          ? `${res.message} Target trip refreshed to the latest cloud version.`
          : res.message,
      });
      return;
    }

    setStatusMessage({
      tone: "success",
      text: `Added "${place.name}" to ${targetTrip.destination} — Day ${effectiveDay}.`,
    });
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  {isFood
                    ? "Food & Dining (Live OpenStreetMap)"
                    : "Temples & Shrines (Live OpenStreetMap)"}
                </h1>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
                  User-Triggered Live Search
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                {isFood
                  ? "Search live restaurants, cafes, and eateries mapped in OpenStreetMap for your destination. Only tagged OpenStreetMap fields are shown; menus and prices are not invented."
                  : "Search live places of worship mapped in OpenStreetMap for your destination. Darshan schedules, aarti times, and dress rules must be verified directly with the temple trust."}
              </p>
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
              >
                © OpenStreetMap contributors
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {targetTrip ? (
              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                <div>
                  <label
                    htmlFor={`${mode}-target-trip`}
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Target Trip
                  </label>
                  <select
                    id={`${mode}-target-trip`}
                    value={targetTrip.id}
                    onChange={(e) => {
                      const nextTripId = e.target.value;
                      setSelectedTripId(nextTripId);
                      setSelectedDay(1);
                    }}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800"
                  >
                    {trips.map((trip) => (
                      <option key={trip.id} value={trip.id}>
                        {trip.destination}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`${mode}-target-day`}
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Target Day
                  </label>
                  <select
                    id={`${mode}-target-day`}
                    value={effectiveDay}
                    onChange={(e) => setSelectedDay(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800"
                  >
                    {targetTrip.itinerary.map((d) => (
                      <option key={d.dayNumber} value={d.dayNumber}>
                        Day {d.dayNumber}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <Link
                href="/planner?mode=new"
                className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Plan a Trip First
              </Link>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-8">
              <label htmlFor={`${mode}-destination-input`} className="sr-only">
                Destination city or town
              </label>
              <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
              <input
                id={`${mode}-destination-input`}
                type="text"
                value={destinationInput}
                onChange={(e) => setDestinationInputOverride(e.target.value)}
                placeholder={
                  isFood
                    ? "Enter city or destination (e.g., Jaipur, Varanasi, Kochi)"
                    : "Enter city or destination (e.g., Varanasi, Madurai, Rishikesh)"
                }
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </div>

            <div className="sm:col-span-4">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching OSM...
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

          {isFood && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50/70 px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-stone-700">
                <SlidersHorizontal className="h-3.5 w-3.5 text-teal-700" />
                <span>
                  Profile food preference:{" "}
                  <strong className="text-stone-900">
                    {travelPreferences.foodPreference}
                  </strong>
                  {prefersVegetarian
                    ? " (OSM entries often omit dietary tags; check locally)."
                    : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 font-medium text-stone-700">
                  <input
                    type="checkbox"
                    checked={filterOsmVegOnly}
                    onChange={(e) => setFilterOsmVegOnly(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-stone-300 text-teal-700"
                  />
                  OSM vegetarian tag only
                </label>
                <Link
                  href="/profile"
                  className="font-semibold text-teal-700 hover:text-teal-800"
                >
                  Update in Profile
                </Link>
              </div>
            </div>
          )}
        </section>

        {statusMessage && (
          <div
            role="status"
            className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium sm:text-sm ${
              statusMessage.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : statusMessage.tone === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-sky-200 bg-sky-50 text-sky-900"
            }`}
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{statusMessage.text}</span>
          </div>
        )}

        {errorState && (
          <section
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-3xl border border-rose-200 bg-rose-50/70 p-5 text-xs text-rose-950 sm:flex-row sm:items-center sm:text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
              <div>
                <p className="font-bold">Live OpenStreetMap Search Unavailable</p>
                <p className="mt-0.5 text-rose-900">{errorState}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runLiveSearch(lastSearchedQuery ?? undefined)}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-rose-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-900 disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Search
            </button>
          </section>
        )}

        {!errorState && places === null && (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <p className="text-sm font-bold text-stone-900">
              {isFood
                ? "Search Live OpenStreetMap Dining Places"
                : "Search Live OpenStreetMap Temples & Shrines"}
            </p>
            <p className="mx-auto mt-1 max-w-xl text-xs text-stone-500">
              Enter a destination above and submit{" "}
              <strong>Search Live (OSM)</strong> to fetch real mapped entries
              from OpenStreetMap. No placeholder or sample listings are shown as
              search results.
            </p>
          </section>
        )}

        {!errorState && places !== null && places.length === 0 && (
          <section className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <p className="text-sm font-bold text-stone-900">
              No live OpenStreetMap {isFood ? "dining places" : "temples or shrines"}{" "}
              found near {cityDisplayName || lastSearchedQuery}
            </p>
            <p className="max-w-lg text-xs text-stone-500">
              OpenStreetMap returned 0 mapped results within 6 km for this
              query. Check spelling, try a larger nearby city, or retry the
              search.
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runLiveSearch(lastSearchedQuery ?? undefined)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Search
            </button>
          </section>
        )}

        {!errorState && places !== null && places.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
              <p className="font-semibold text-stone-800">
                Showing {visiblePlaces.length} of {places.length} live
                OpenStreetMap {isFood ? "dining results" : "temple & shrine results"}{" "}
                near {cityDisplayName}
              </p>
              <div className="flex flex-wrap items-center gap-3">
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
                <span>Data © OpenStreetMap contributors</span>
              </div>
            </div>

            {visiblePlaces.length === 0 ? (
              <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center text-xs text-stone-600">
                None of the {places.length} OpenStreetMap entries include a{" "}
                <code>diet:vegetarian</code> or vegetarian cuisine tag. Uncheck{" "}
                <strong>OSM vegetarian tag only</strong> above to inspect all
                returned OpenStreetMap places.
              </section>
            ) : (
              <section
                className={
                  isFood
                    ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
                    : "grid gap-5 md:grid-cols-2"
                }
              >
                {visiblePlaces.map((place) => {
                  const isSaved = savedPlaceIds.includes(place.id);
                  const alreadyInDay = targetDayObj
                    ? isPlaceInDay(targetDayObj, place)
                    : false;

                  return (
                    <article
                      key={place.id}
                      className="flex flex-col justify-between rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                              isFood
                                ? "bg-amber-50 text-amber-900 ring-amber-200"
                                : "bg-orange-50 text-orange-800 ring-orange-200"
                            }`}
                          >
                            {isFood && <UtensilsCrossed className="h-3 w-3" />}
                            {place.destination} · OSM
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleToggleSave(place.id)}
                            aria-label={
                              isSaved
                                ? `Remove ${place.name} from saved places`
                                : `Save ${place.name}`
                            }
                            className={`inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                              isSaved
                                ? "bg-teal-50 text-teal-800 ring-1 ring-teal-200"
                                : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                            }`}
                          >
                            <Bookmark
                              className={`h-3.5 w-3.5 ${
                                isSaved ? "fill-teal-700" : ""
                              }`}
                            />
                            {isSaved ? "Saved" : "Save"}
                          </button>
                        </div>

                        <h2 className="mt-3 text-base font-bold text-stone-900">
                          {place.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-stone-500">
                          {place.address || place.destination}
                        </p>

                        {isFood ? (
                          <div className="mt-3 space-y-2 rounded-2xl bg-stone-50 p-3 text-xs">
                            <p className="text-stone-700">
                              <strong className="text-stone-900">
                                Cuisine:
                              </strong>{" "}
                              {formatOsmTagLabel(place.osmMeta?.cuisine)}
                            </p>
                            <p className="text-stone-700">
                              <strong className="text-stone-900">
                                Opening Hours:
                              </strong>{" "}
                              {place.osmMeta?.openingHours ?? "Not available"}
                            </p>
                            <p className="text-stone-700">
                              <strong className="text-stone-900">
                                Vegetarian Tag (OSM):
                              </strong>{" "}
                              {formatOsmTagLabel(place.osmMeta?.dietVegetarian)}
                            </p>
                            <p className="text-stone-700">
                              <strong className="text-stone-900">
                                Menus &amp; Prices:
                              </strong>{" "}
                              Not available
                            </p>
                          </div>
                        ) : (
                          <div className="mt-3 space-y-2 rounded-2xl bg-stone-50 p-3 text-xs">
                            <p className="flex items-center gap-1.5 text-stone-700">
                              <Clock className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                              <span>
                                <strong className="text-stone-900">
                                  Opening Hours:
                                </strong>{" "}
                                {place.osmMeta?.openingHours ?? "Not available"}
                              </span>
                            </p>
                            <p className="flex items-center gap-1.5 text-stone-700">
                              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                              <span>
                                <strong className="text-stone-900">
                                  Darshan &amp; Aarti Times:
                                </strong>{" "}
                                Not available
                              </span>
                            </p>
                            <p className="text-stone-700">
                              <strong className="text-stone-900">
                                Tradition / Religion:
                              </strong>{" "}
                              {formatOsmTagLabel(place.osmMeta?.religion)}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3.5">
                        <button
                          type="button"
                          onClick={() => void handleDirections(place)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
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
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                            !targetTrip || alreadyInDay
                              ? "cursor-not-allowed bg-stone-100 text-stone-600 ring-1 ring-stone-200"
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
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
