"use client";

import { ExploreOsmSearch } from "@/components/ExploreOsmSearch";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bookmark,
  CalendarPlus,
  Clock,
  Info,
  LocateFixed,
  Navigation,
  Search,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { CATEGORY_META, MOCK_PLACES } from "@/data/mockData";
import { formatInr } from "@/lib/date";
import { calculateDistanceKm, formatDistanceKm } from "@/lib/geo";
import {
  openDirectionsWithPermission,
  requestCurrentPositionOnTap,
} from "@/lib/maps";
import { addPlaceToTripDay, isPlaceInDay } from "@/lib/trips";
import type { Coordinates, Place, PlaceCategory } from "@/types/travel";

export function ExploreView() {
  const {
    trips,
    savedPlaceIds,
    syncMode,
    authLoading,
    cloudLoading,
    cloudError,
    saveTrip,
    toggleSavePlace,
  } = useYatraMate();

  const isLoadingCloud = syncMode === "cloud" && (authLoading || cloudLoading);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<PlaceCategory | "all">("all");
  const [destinationFilter, setDestinationFilter] = useState<string>("all");
  const [savedOnly, setSavedOnly] = useState(false);

  const [selectedTripId, setSelectedTripId] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [busyPlaceId, setBusyPlaceId] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [locatingNearby, setLocatingNearby] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "success" | "warning" | "info";
    text: string;
  } | null>(null);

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

  const destinations = useMemo(() => {
    return Array.from(new Set(MOCK_PLACES.map((p) => p.destination)));
  }, []);

  const filteredPlaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = MOCK_PLACES.filter((place) => {
      if (category !== "all" && place.category !== category) return false;
      if (
        destinationFilter !== "all" &&
        place.destination !== destinationFilter
      ) {
        return false;
      }
      if (savedOnly && !savedPlaceIds.includes(place.id)) return false;
      if (
        q &&
        !`${place.name} ${place.destination} ${place.description} ${place.bestSeason}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    }).map((place) => ({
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
  }, [category, destinationFilter, query, savedOnly, savedPlaceIds, userCoords]);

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
        text: "Location permission was denied or unavailable. Browse by destination filter instead.",
      });
      return;
    }

    setUserCoords(coords);
    setStatusMessage({
      tone: "info",
      text: "Sorted places by distance from your current location.",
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

  return (
    <AppShell>
      <div className="space-y-6">
        <ExploreOsmSearch
          targetTrip={targetTrip}
          effectiveDay={effectiveDay}
          savedPlaceIds={savedPlaceIds}
          onToggleSavePlace={toggleSavePlace}
          onSaveTrip={saveTrip}
          onNotify={setStatusMessage}
        />

        {/* Header & Target Trip Day Selector */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                Place Explorer
              </h1>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Browse attractions, food, hotels, temples, transport, and shopping
                with budget estimates and best-season info. Bookmarks sync in{" "}
                {syncMode === "cloud" ? "Cloud Mode" : "Local Demo Mode"}.
              </p>
            </div>

            {targetTrip ? (
              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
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
              <span className="inline-flex min-h-10 items-center rounded-xl border border-stone-200 bg-stone-50 px-4 py-2 text-xs font-medium text-stone-600">
                Loading your trips...
              </span>
            ) : (
              <Link
                href="/planner?mode=new"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Create a Trip to Add Places
              </Link>
            )}
          </div>

          {/* Search & Filters */}
          <div className="mt-5 grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <label htmlFor="explore-search" className="sr-only">
                Search places
              </label>
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
              <input
                id="explore-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search places, cities, food, temples..."
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </div>

            <div className="sm:col-span-4">
              <select
                aria-label="Filter by destination"
                value={destinationFilter}
                onChange={(e) => setDestinationFilter(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-800"
              >
                <option value="all">All Destinations</option>
                {destinations.map((dest) => (
                  <option key={dest} value={dest}>
                    {dest}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              aria-pressed={savedOnly}
              onClick={() => setSavedOnly((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:col-span-2 ${
                savedOnly
                  ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                  : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Saved ({savedPlaceIds.length})
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={category === "all"}
              onClick={() => setCategory("all")}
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
                onClick={() => setCategory(key as PlaceCategory)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  category === key
                    ? "bg-teal-700 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {meta.label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={Boolean(userCoords)}
              disabled={locatingNearby}
              onClick={() => void handleSortNearbyTap()}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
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

        {/* Places Grid */}
        {filteredPlaces.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-stone-800">
              No places match your current filters.
            </p>
          </section>
        ) : (
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
                        onClick={() => void handleToggleSave(place.id)}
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

                    <h2 className="mt-3 text-base font-bold text-stone-900">
                      {place.name}
                    </h2>
                    <p className="mt-0.5 text-xs font-medium text-stone-500">
                      {place.destination}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-stone-600">
                      {place.description}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-stone-600">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-stone-50 px-2 py-1">
                        <Sparkles className="h-3 w-3 text-amber-700" />
                        Best: {place.bestSeason}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-stone-50 px-2 py-1">
                        <Clock className="h-3 w-3 text-teal-700" />
                        {place.durationLabel}
                      </span>
                      <span className="rounded-lg bg-stone-50 px-2 py-1 font-semibold text-stone-800">
                        {place.priceNote ??
                          `Est. ${
                            place.estimatedCostInr === 0
                              ? "Free"
                              : formatInr(place.estimatedCostInr)
                          }`}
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
                      disabled={!targetTrip || alreadyInDay || busyPlaceId === place.id}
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
          </section>
        )}
      </div>
    </AppShell>
  );
}
