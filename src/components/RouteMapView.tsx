"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Info,
  MapPin,
  Navigation,
  Plus,
  Route,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { CATEGORY_META } from "@/data/mockData";
import { addDaysToDateString, formatLocalDate } from "@/lib/date";
import {
  buildOsmEmbedUrl,
  openDirectionsWithPermission,
  openMultiStopRouteWithPermission,
} from "@/lib/maps";
import type { ItineraryActivity } from "@/types/travel";

export function RouteMapView() {
  const { trips, syncMode, authLoading, cloudLoading } = useYatraMate();

  const [selectedTripId, setSelectedTripId] = useState("");
  const [selectedDay, setSelectedDay] = useState(1);
  const [focusedStopId, setFocusedStopId] = useState("");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [launchingRoute, setLaunchingRoute] = useState(false);

  const isLoadingCloud = syncMode === "cloud" && (authLoading || cloudLoading);

  const activeTrip = useMemo(() => {
    if (selectedTripId) {
      const matched = trips.find((t) => t.id === selectedTripId);
      if (matched) return matched;
    }
    return trips[0] ?? null;
  }, [selectedTripId, trips]);

  const effectiveDay = useMemo(() => {
    if (!activeTrip) return 1;
    return Math.min(Math.max(1, selectedDay), activeTrip.days);
  }, [activeTrip, selectedDay]);

  const dayPlan = useMemo(() => {
    if (!activeTrip) return null;
    return (
      activeTrip.itinerary.find((d) => d.dayNumber === effectiveDay) ??
      activeTrip.itinerary[0] ??
      null
    );
  }, [activeTrip, effectiveDay]);

  const stops = useMemo(() => dayPlan?.activities ?? [], [dayPlan]);

  const focusedStop = useMemo(() => {
    if (stops.length === 0) return null;
    if (focusedStopId) {
      const found = stops.find((s) => s.id === focusedStopId);
      if (found) return found;
    }
    return stops.find((s) => Boolean(s.coordinates)) ?? stops[0];
  }, [focusedStopId, stops]);

  const mapEmbedUrl = focusedStop?.coordinates
    ? buildOsmEmbedUrl(focusedStop.coordinates)
    : null;

  const handleLaunchDayRoute = async () => {
    if (!activeTrip) return;
    setLaunchingRoute(true);
    const res = await openMultiStopRouteWithPermission({
      stops,
      destination: activeTrip.destination,
    });
    setStatusNotice(res.message);
    setLaunchingRoute(false);
  };

  const handleStopDirections = async (stop: ItineraryActivity) => {
    if (!activeTrip) return;
    const res = await openDirectionsWithPermission({
      placeName: stop.title,
      destination: activeTrip.destination,
      address: stop.address,
      coordinates: stop.coordinates,
    });
    setStatusNotice(res.message);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                Route Map &amp; Day Directions
              </h1>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Preview your ordered stops on an OpenStreetMap view (no paid map
                keys) or open Google Maps directions. Location is requested only
                when you tap a Directions button.
              </p>
            </div>

            {activeTrip && (
              <div className="flex flex-wrap items-end gap-2.5">
                <div>
                  <label
                    htmlFor="route-trip-select"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Trip
                  </label>
                  <select
                    id="route-trip-select"
                    value={activeTrip.id}
                    onChange={(e) => {
                      setSelectedTripId(e.target.value);
                      setSelectedDay(1);
                      setFocusedStopId("");
                    }}
                    className="mt-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800"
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
                    htmlFor="route-day-select"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Day
                  </label>
                  <select
                    id="route-day-select"
                    value={effectiveDay}
                    onChange={(e) => {
                      setSelectedDay(Number(e.target.value));
                      setFocusedStopId("");
                    }}
                    className="mt-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800"
                  >
                    {activeTrip.itinerary.map((d) => (
                      <option key={d.dayNumber} value={d.dayNumber}>
                        Day {d.dayNumber} ({d.activities.length} stops)
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={stops.length === 0 || launchingRoute}
                  onClick={() => void handleLaunchDayRoute()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Route className="h-4 w-4" />
                  {launchingRoute ? "Opening..." : "Open Full Day Route"}
                </button>
              </div>
            )}
          </div>
        </section>

        {statusNotice && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-medium text-sky-900 sm:text-sm"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}

        {isLoadingCloud && !activeTrip ? (
          <section className="rounded-3xl border border-stone-200 bg-white p-10 text-center text-sm font-semibold text-stone-700">
            Loading your cloud trips...
          </section>
        ) : !activeTrip ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <p className="text-base font-bold text-stone-900">No trips found</p>
            <p className="mt-1 text-sm text-stone-500">
              Plan a trip first to preview daily stops and launch route directions.
            </p>
            <Link
              href="/planner?mode=new"
              className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Plan New Trip
            </Link>
          </section>
        ) : (
          <section className="grid gap-6 lg:grid-cols-12">
            {/* Ordered Stop List */}
            <div className="space-y-3 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-5">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Day {effectiveDay}: {dayPlan?.title ?? "Daily Route"}
                </h2>
                <p className="text-xs text-stone-500">
                  {formatLocalDate(
                    addDaysToDateString(activeTrip.startDate, effectiveDay - 1)
                  )}
                </p>
              </div>

              {stops.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-xs text-stone-600">
                  No stops on Day {effectiveDay} yet.{" "}
                  <Link
                    href={`/planner?tripId=${encodeURIComponent(activeTrip.id)}`}
                    className="font-semibold text-teal-700 underline"
                  >
                    Add stops in Trip Planner
                  </Link>
                  .
                </div>
              ) : (
                <ol className="space-y-2.5">
                  {stops.map((stop, idx) => {
                    const isFocused = focusedStop?.id === stop.id;
                    const meta = CATEGORY_META[stop.category];
                    return (
                      <li
                        key={stop.id}
                        className={`rounded-2xl border p-3.5 transition ${
                          isFocused
                            ? "border-teal-500 bg-teal-50/40"
                            : "border-stone-200 bg-stone-50/50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setFocusedStopId(stop.id)}
                            className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-stone-900">
                                {stop.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-stone-500">
                                {stop.timeSlot} · {meta.label}
                                {stop.address ? ` · ${stop.address}` : ""}
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleStopDirections(stop)}
                            className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                          >
                            <Navigation className="h-3 w-3 text-teal-700" />
                            Directions
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            {/* Free OpenStreetMap Preview */}
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-stone-900">
                    Map Preview
                  </h2>
                  <p className="text-xs text-stone-500">
                    {focusedStop
                      ? `Centered on Stop: ${focusedStop.title}`
                      : "Select a stop with coordinates to preview its location."}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-medium text-stone-600">
                  <MapPin className="h-3 w-3 text-teal-700" />
                  OpenStreetMap Embed
                </span>
              </div>

              {mapEmbedUrl ? (
                <div className="mt-4 overflow-hidden rounded-2xl border border-stone-200">
                  <iframe
                    title={`Map preview for ${focusedStop?.title ?? "selected stop"}`}
                    src={mapEmbedUrl}
                    className="h-80 w-full sm:h-96"
                    loading="lazy"
                  />
                </div>
              ) : (
                <div className="mt-4 flex h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center">
                  <MapPin className="h-7 w-7 text-stone-400" />
                  <p className="mt-2 text-sm font-semibold text-stone-800">
                    No coordinates stored for this stop
                  </p>
                  <p className="mt-1 max-w-md text-xs text-stone-500">
                    Custom stops without lat/lng coordinates can still be opened
                    by name in Google Maps using the Directions button.
                  </p>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
