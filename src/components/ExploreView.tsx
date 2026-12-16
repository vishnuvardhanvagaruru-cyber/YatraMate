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
  KeyRound,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { CATEGORY_META } from "@/data/mockData";
import { calculateDistanceKm, formatDistanceKm } from "@/lib/geo";
import {
  openDirectionsWithPermission,
  requestCurrentPositionOnTap,
} from "@/lib/maps";
import {
  fetchOsmPlacesClient,
  formatOsmRetrievedLabel,
  OSM_CATEGORY_OPTIONS,
} from "@/lib/osmClient";
import { addPlaceToTripDay, isPlaceInDay } from "@/lib/trips";
import type { Coordinates, Place, PlaceCategory } from "@/types/travel";

interface SearchErrorState {
  reason?: string;
  message: string;
}

export function ExploreView() {
  const {
    trips,
    savedPlaceIds,
    travelPreferences,
    syncMode,
    authLoading,
    cloudLoading,
    cloudError,
    saveTrip,
    toggleSavePlace,
  } = useYatraMate();

  const isLoadingCloud = syncMode === "cloud" && (authLoading || cloudLoading);

  const [selectedTripId, setSelectedTripId] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<number>(1);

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

  const [cityInputOverride, setCityInputOverride] = useState<string | null>(
    null
  );
  const cityInput = cityInputOverride ?? targetTrip?.destination ?? "";
  const [category, setCategory] = useState<PlaceCategory | "all">("all");
  const [refineQuery, setRefineQuery] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);

  const [loading, setLoading] = useState(false);
  const [pendingCity, setPendingCity] = useState<string | null>(null);
  const [lastSearch, setLastSearch] = useState<{
    city: string;
    category: PlaceCategory | "all";
  } | null>(null);
  const [cityDisplayName, setCityDisplayName] = useState<string | null>(null);
  const [livePlaces, setLivePlaces] = useState<Place[] | null>(null);
  const [retrievalMeta, setRetrievalMeta] = useState<{
    cached: boolean;
    retrievedAt: string;
  } | null>(null);
  const [errorState, setErrorState] = useState<SearchErrorState | null>(null);

  const [busyPlaceId, setBusyPlaceId] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [locatingNearby, setLocatingNearby] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "success" | "warning" | "info";
    text: string;
  } | null>(null);

  const runLiveSearch = async (
    cityOverride?: string,
    categoryOverride?: PlaceCategory | "all"
  ) => {
    const city = (cityOverride ?? cityInput).trim();
    const targetCategory = categoryOverride ?? category;

    if (city.length < 2) {
      setErrorState({
        reason: "invalid_query",
        message:
          "Enter at least 2 characters for a city or destination (for example, Jaipur, Kochi, or Varanasi).",
      });
      return;
    }

    setLoading(true);
    setPendingCity(city);
    setErrorState(null);
    setStatusMessage(null);
    setLastSearch({ city, category: targetCategory });

    const res = await fetchOsmPlacesClient(city, targetCategory, {
      stripSampleCatalogNote: true,
    });

    setLoading(false);
    setPendingCity(null);

    if (!res.ok) {
      setLivePlaces(null);
      setCityDisplayName(null);
      setRetrievalMeta(null);
      setErrorState({
        reason: res.reason,
        message: res.message,
      });
      return;
    }

    setCityDisplayName(res.cityDisplayName);
    setLivePlaces(res.places);
    setRetrievalMeta(
      res.retrievedAt
        ? {
            cached: res.cached,
            retrievedAt: res.retrievedAt,
          }
        : null
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLiveSearch();
  };

  const handleSelectCategory = (nextCategory: PlaceCategory | "all") => {
    setCategory(nextCategory);
  };

  const filteredPlaces = useMemo(() => {
    if (!livePlaces) return [];

    const q = refineQuery.trim().toLowerCase();
    const canFilterByCategoryLocally =
      lastSearch?.category === "all" || lastSearch?.category === category;

    const list = livePlaces
      .filter((place) => {
        if (
          canFilterByCategoryLocally &&
          category !== "all" &&
          place.category !== category
        ) {
          return false;
        }
        if (savedOnly && !savedPlaceIds.includes(place.id)) return false;
        if (
          q &&
          !`${place.name} ${place.address} ${place.destination} ${place.description} ${place.osmMeta?.cuisine ?? ""}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((place) => ({
        place,
        distanceKm:
          userCoords && place.coordinates
            ? calculateDistanceKm(userCoords, place.coordinates)
            : null,
      }));

    if (userCoords) {
      list.sort((a, b) => {
        if (a.distanceKm === null) return 1;
        if (b.distanceKm === null) return -1;
        return a.distanceKm - b.distanceKm;
      });
    }

    return list;
  }, [
    category,
    lastSearch,
    livePlaces,
    refineQuery,
    savedOnly,
    savedPlaceIds,
    userCoords,
  ]);

  const categoryDiffersFromLastSearch =
    Boolean(lastSearch) &&
    lastSearch?.category !== "all" &&
    lastSearch?.category !== category;

  const handleSortNearbyTap = async () => {
    if (userCoords) {
      setUserCoords(null);
      setStatusMessage({ tone: "info", text: "Cleared nearby distance sort." });
      return;
    }

    setLocatingNearby(true);
    const coords = await requestCurrentPositionOnTap();
    setLocatingNearby(false);

    if (!coords) {
      setStatusMessage({
        tone: "warning",
        text: "Location permission was denied or unavailable. Use destination search and category filters instead.",
      });
      return;
    }

    setUserCoords(coords);
    setStatusMessage({
      tone: "info",
      text: "Sorted loaded live places by distance from your current location.",
    });
  };

  const handleToggleSave = async (placeId: string) => {
    const res = await toggleSavePlace(placeId);
    if (!res.ok && res.message) {
      setStatusMessage({ tone: "warning", text: res.message });
    }
  };

  const handleDirections = async (place: Place) => {
    const res = await openDirectionsWithPermission({
      placeName: place.name,
      destination: place.destination,
      address: place.address,
      coordinates: place.coordinates,
    });
    setStatusMessage({ tone: "info", text: res.message });
  };

  const handleAddToTripDay = async (place: Place) => {
    if (!targetTrip) {
      setStatusMessage({
        tone: "warning",
        text: "Create or save a trip in the Trip Planner first before adding places.",
      });
      return;
    }

    const addedResult = addPlaceToTripDay(targetTrip, effectiveDay, place);
    if (!addedResult.added) {
      setStatusMessage({ tone: "warning", text: addedResult.message });
      return;
    }

    setBusyPlaceId(place.id);
    const saveRes = await saveTrip(addedResult.trip);
    setBusyPlaceId(null);

    if (!saveRes.ok) {
      setStatusMessage({
        tone: "warning",
        text: saveRes.conflict
          ? `${saveRes.message} Target trip refreshed to the latest cloud version.`
          : saveRes.message,
      });
      return;
    }

    setStatusMessage({
      tone: "success",
      text: `Added "${place.name}" to ${targetTrip.destination} — Day ${effectiveDay}.`,
    });
  };

  const isMissingKeyError = errorState?.reason === "missing_key";
  const isQuotaError =
    errorState?.reason === "quota_exceeded" ||
    errorState?.reason === "rate_limit";
  const isNoLocationMatch = errorState?.reason === "no_results";

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header, Attribution & Target Trip Selector */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  Place Explorer
                </h1>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
                  User-Triggered Live Search
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Search real places around any city via the server-side Geoapify
                Places API (OpenStreetMap data). Searches run only when you
                submit. Bookmarks and trip updates sync in{" "}
                {syncMode === "cloud" ? "Cloud Mode" : "Local Demo Mode"}.
              </p>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <a
                  href="https://www.geoapify.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
                >
                  Powered by Geoapify
                  <ExternalLink className="h-3 w-3" />
                </a>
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
            </div>

            {targetTrip ? (
              <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:flex sm:items-center">
                <div>
                  <label
                    htmlFor="explore-target-trip"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Target Trip
                  </label>
                  <select
                    id="explore-target-trip"
                    value={targetTrip.id}
                    onChange={(e) => {
                      setSelectedTripId(e.target.value);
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
                    htmlFor="explore-target-day"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Target Day
                  </label>
                  <select
                    id="explore-target-day"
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
            ) : isLoadingCloud ? (
              <span className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-stone-200 bg-stone-50 px-4 py-2 text-xs font-medium text-stone-600">
                Loading your trips...
              </span>
            ) : (
              <Link
                href="/planner?mode=new"
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Create a Trip to Add Places
              </Link>
            )}
          </div>

          {/* Active Travel Preferences Summary */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-stone-700">
              <SlidersHorizontal className="h-3.5 w-3.5 text-teal-700" />
              <span className="font-semibold text-stone-900">
                Your Profile Preferences:
              </span>
              <span>{travelPreferences.travelStyle} pace</span>
              <span>·</span>
              <span>{travelPreferences.budgetPreference}</span>
              <span>·</span>
              <span>{travelPreferences.foodPreference}</span>
              {travelPreferences.interests.length > 0 && (
                <>
                  <span>·</span>
                  <span>
                    Interests: {travelPreferences.interests.join(", ")}
                  </span>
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

          {/* Live Geoapify Search Form */}
          <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <label htmlFor="explore-city-input" className="sr-only">
                City or destination to search
              </label>
              <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
              <input
                id="explore-city-input"
                type="text"
                value={cityInput}
                onChange={(e) => setCityInputOverride(e.target.value)}
                placeholder="Enter city or destination (e.g., Jaipur, Varanasi, Kochi)"
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="explore-category-select" className="sr-only">
                Search category
              </label>
              <select
                id="explore-category-select"
                value={category}
                onChange={(e) =>
                  handleSelectCategory(e.target.value as PlaceCategory | "all")
                }
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-800"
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
                    Search Live Places
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Category Filter Pills */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={category === "all"}
              onClick={() => handleSelectCategory("all")}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                category === "all"
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              All Categories
            </button>
            {Object.entries(CATEGORY_META).map(([key, meta]) => (
              <button
                key={key}
                type="button"
                aria-pressed={category === key}
                onClick={() => handleSelectCategory(key as PlaceCategory)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  category === key
                    ? "bg-teal-700 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {meta.label}
              </button>
            ))}

            {categoryDiffersFromLastSearch && lastSearch && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void runLiveSearch(lastSearch.city, category)}
                className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 ring-1 ring-teal-200 hover:bg-teal-100 disabled:opacity-60"
              >
                <Search className="h-3 w-3" />
                Query Geoapify for{" "}
                {category === "all"
                  ? "All Categories"
                  : CATEGORY_META[category].label}
              </button>
            )}
          </div>

          {/* Local Refinement Controls for Returned Live Results */}
          {livePlaces && livePlaces.length > 0 && (
            <div className="mt-4 grid gap-2.5 border-t border-stone-100 pt-4 sm:grid-cols-12">
              <div className="relative sm:col-span-6">
                <label htmlFor="explore-refine-search" className="sr-only">
                  Filter loaded places
                </label>
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                <input
                  id="explore-refine-search"
                  type="search"
                  value={refineQuery}
                  onChange={(e) => setRefineQuery(e.target.value)}
                  placeholder="Filter loaded results by name, street, or cuisine..."
                  className="w-full rounded-xl border border-stone-300 py-2 pl-9 pr-3 text-xs text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm"
                />
              </div>

              <button
                type="button"
                aria-pressed={savedOnly}
                onClick={() => setSavedOnly((prev) => !prev)}
                className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition sm:col-span-3 ${
                  savedOnly
                    ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                    : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                Saved ({savedPlaceIds.length})
              </button>

              <button
                type="button"
                aria-pressed={Boolean(userCoords)}
                disabled={locatingNearby}
                onClick={() => void handleSortNearbyTap()}
                className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition sm:col-span-3 ${
                  userCoords
                    ? "bg-teal-50 text-teal-800 ring-1 ring-teal-300"
                    : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                }`}
              >
                <LocateFixed className="h-3.5 w-3.5 text-teal-700" />
                {locatingNearby
                  ? "Locating..."
                  : userCoords
                  ? "Nearby Active (Clear)"
                  : "Sort by Nearby"}
              </button>
            </div>
          )}
        </section>

        {(statusMessage || cloudError) && (
          <div
            role="status"
            className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium sm:text-sm ${
              cloudError || statusMessage?.tone === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : statusMessage?.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-sky-200 bg-sky-50 text-sky-900"
            }`}
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{cloudError ?? statusMessage?.text}</span>
          </div>
        )}

        {/* Explicit Loading State */}
        {loading && (
          <section
            role="status"
            aria-live="polite"
            className="flex flex-col items-center gap-2 rounded-3xl border border-teal-200 bg-teal-50/50 p-8 text-center"
          >
            <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
            <p className="text-sm font-bold text-stone-900">
              Searching live places near {pendingCity || cityInput}...
            </p>
            <p className="text-xs text-stone-600">
              Querying the server-side Geoapify Places API (OpenStreetMap data).
            </p>
          </section>
        )}

        {/* Missing Key State */}
        {!loading && errorState && isMissingKeyError && (
          <section
            role="alert"
            className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-amber-300 bg-amber-50/80 p-5 text-xs text-amber-950 sm:flex-row sm:items-center sm:text-sm"
          >
            <div className="flex items-start gap-3">
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold">
                  Server Geoapify API Key Not Configured
                </p>
                <p className="mt-0.5 text-amber-900">{errorState.message}</p>
                <p className="mt-1 text-xs text-amber-800">
                  Add <code className="font-semibold">GEOAPIFY_API_KEY</code> to
                  your server environment (for example{" "}
                  <code className="font-semibold">.env.local</code>) and restart
                  the server. Keys stay server-side and are never stored in the
                  browser.
                </p>
              </div>
            </div>
            {lastSearch && (
              <button
                type="button"
                onClick={() =>
                  void runLiveSearch(lastSearch.city, lastSearch.category)
                }
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-amber-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-900"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Search
              </button>
            )}
          </section>
        )}

        {/* Quota / Rate-Limit State */}
        {!loading && errorState && isQuotaError && (
          <section
            role="alert"
            className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-amber-300 bg-amber-50/80 p-5 text-xs text-amber-950 sm:flex-row sm:items-center sm:text-sm"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold">
                  Geoapify Free-Tier Quota or Rate Limit Reached
                </p>
                <p className="mt-0.5 text-amber-900">{errorState.message}</p>
                <p className="mt-1 text-xs text-amber-800">
                  The Geoapify free plan allows 3,000 credits per day. Previously
                  cached city searches remain available during the 30-minute
                  cache window, or you can retry shortly.
                </p>
              </div>
            </div>
            {lastSearch && (
              <button
                type="button"
                onClick={() =>
                  void runLiveSearch(lastSearch.city, lastSearch.category)
                }
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-amber-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-900"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Search
              </button>
            )}
          </section>
        )}

        {/* Empty Destination / Provider / Retry State */}
        {!loading &&
          errorState &&
          !isMissingKeyError &&
          !isQuotaError && (
            <section
              role={isNoLocationMatch ? "status" : "alert"}
              className={`flex flex-col items-start justify-between gap-4 rounded-3xl border p-5 text-xs sm:flex-row sm:items-center sm:text-sm ${
                isNoLocationMatch
                  ? "border-stone-300 bg-white text-stone-900"
                  : "border-rose-200 bg-rose-50/70 text-rose-950"
              }`}
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    isNoLocationMatch ? "text-stone-600" : "text-rose-700"
                  }`}
                />
                <div>
                  <p className="font-bold">
                    {isNoLocationMatch
                      ? "No Matching Location Found"
                      : "Live Place Search Unavailable"}
                  </p>
                  <p className="mt-0.5 opacity-90">{errorState.message}</p>
                </div>
              </div>
              {lastSearch && (
                <button
                  type="button"
                  onClick={() =>
                    void runLiveSearch(lastSearch.city, lastSearch.category)
                  }
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    isNoLocationMatch
                      ? "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
                      : "bg-rose-800 text-white hover:bg-rose-900"
                  }`}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Search
                </button>
              )}
            </section>
          )}

        {/* Pre-Search Prompt (Never searches automatically on load) */}
        {!loading && !errorState && livePlaces === null && (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center sm:p-10">
            <p className="text-sm font-bold text-stone-900">
              Search Real Places When Ready
            </p>
            <p className="mx-auto mt-1.5 max-w-xl text-xs text-stone-500 sm:text-sm">
              Enter a city or town above, choose a category filter, and click{" "}
              <strong>Search Live Places</strong> to load up to 20 real mapped
              results from Geoapify (OpenStreetMap data). No sample or offline
              place catalog is substituted here.
            </p>
          </section>
        )}

        {/* Empty Results from Geoapify */}
        {!loading && !errorState && livePlaces !== null && livePlaces.length === 0 && (
          <section className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <p className="text-sm font-bold text-stone-900">
              No live places found near{" "}
              {cityDisplayName || lastSearch?.city || "that destination"} in this
              category
            </p>
            <p className="max-w-lg text-xs text-stone-500">
              Geoapify returned 0 matching OpenStreetMap entries within 5 km. Try
              switching to <strong>All Categories</strong>, broadening the city
              name, or retrying.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {category !== "all" && lastSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory("all");
                    void runLiveSearch(lastSearch.city, "all");
                  }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <Search className="h-3.5 w-3.5" />
                  Search All Categories
                </button>
              )}
              {lastSearch && (
                <button
                  type="button"
                  onClick={() =>
                    void runLiveSearch(lastSearch.city, lastSearch.category)
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Search
                </button>
              )}
            </div>
          </section>
        )}

        {/* Live Geoapify Results Section */}
        {!loading && !errorState && livePlaces !== null && livePlaces.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-xs text-stone-600 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-stone-900">
                  Showing {filteredPlaces.length} of {livePlaces.length} live
                  places near {cityDisplayName}
                </p>
                {retrievalMeta && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700">
                    <Clock className="h-3 w-3 text-teal-700" />
                    {formatOsmRetrievedLabel(
                      retrievalMeta.cached,
                      retrievalMeta.retrievedAt
                    )}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[11px] text-stone-500">
                  Powered by Geoapify · © OpenStreetMap contributors
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLivePlaces(null);
                    setCityDisplayName(null);
                    setRetrievalMeta(null);
                    setLastSearch(null);
                    setRefineQuery("");
                    setSavedOnly(false);
                    setErrorState(null);
                  }}
                  className="font-semibold text-teal-700 hover:text-teal-800"
                >
                  Clear results
                </button>
              </div>
            </div>

            {filteredPlaces.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center">
                <p className="text-sm font-semibold text-stone-800">
                  No loaded places match your active filters.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {(refineQuery || savedOnly || lastSearch?.category === "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setRefineQuery("");
                        setSavedOnly(false);
                        if (lastSearch?.category === "all") {
                          setCategory("all");
                        }
                      }}
                      className="inline-flex min-h-9 items-center rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                    >
                      Reset Local Filters
                    </button>
                  )}
                  {categoryDiffersFromLastSearch && lastSearch && (
                    <button
                      type="button"
                      onClick={() =>
                        void runLiveSearch(lastSearch.city, category)
                      }
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      <Search className="h-3.5 w-3.5" />
                      Search Geoapify for{" "}
                      {category === "all"
                        ? "All Categories"
                        : CATEGORY_META[category].label}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredPlaces.map(({ place, distanceKm }) => {
                  const meta = CATEGORY_META[place.category];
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            {distanceKm !== null && (
                              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                                {formatDistanceKm(distanceKm)}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            aria-label={
                              isSaved
                                ? `Remove ${place.name} from saved places`
                                : `Save ${place.name}`
                            }
                            onClick={() => void handleToggleSave(place.id)}
                            className={`inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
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
                        <p className="mt-0.5 text-xs font-medium text-stone-500">
                          {place.address || place.destination}
                        </p>
                        <p className="mt-2 text-xs leading-relaxed text-stone-600">
                          {place.description}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-stone-600">
                          {place.osmMeta?.openingHours && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-stone-50 px-2 py-1">
                              <Clock className="h-3 w-3 text-teal-700" />
                              {place.osmMeta.openingHours}
                            </span>
                          )}
                          {place.osmMeta?.cuisine && (
                            <span className="rounded-lg bg-stone-50 px-2 py-1">
                              Cuisine: {place.osmMeta.cuisine}
                            </span>
                          )}
                          {place.osmMeta?.dietVegetarian && (
                            <span className="rounded-lg bg-emerald-50 px-2 py-1 font-medium text-emerald-800">
                              Veg: {place.osmMeta.dietVegetarian}
                            </span>
                          )}
                          <span className="rounded-lg bg-stone-50 px-2 py-1 font-semibold text-stone-800">
                            {place.priceNote ?? "Check locally (OSM)"}
                          </span>
                        </div>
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
                            !targetTrip ||
                            alreadyInDay ||
                            busyPlaceId === place.id
                          }
                          onClick={() => void handleAddToTripDay(place)}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                            !targetTrip || alreadyInDay
                              ? "cursor-not-allowed bg-stone-100 text-stone-600 ring-1 ring-stone-200"
                              : "bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60"
                          }`}
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          {alreadyInDay
                            ? `In Day ${effectiveDay}`
                            : busyPlaceId === place.id
                            ? "Adding..."
                            : `Add to Day ${effectiveDay}`}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
