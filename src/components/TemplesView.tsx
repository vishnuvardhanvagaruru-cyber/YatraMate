"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bookmark,
  CalendarPlus,
  Clock,
  Info,
  Navigation,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { DEMO_TEMPLE_GUIDES, MOCK_PLACES } from "@/data/mockData";
import { openDirectionsWithPermission } from "@/lib/maps";
import { addPlaceToTripDay, isPlaceInDay } from "@/lib/trips";
import type { DemoTempleGuide } from "@/types/travel";

export function TemplesView() {
  const { trips, savedPlaceIds, saveTrip, toggleSavePlace } = useYatraMate();
  const [destinationFilter, setDestinationFilter] = useState("all");
  const [selectedTripId, setSelectedTripId] = useState("");
  const [selectedDay, setSelectedDay] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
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

  const destinations = useMemo(
    () => Array.from(new Set(DEMO_TEMPLE_GUIDES.map((t) => t.destination))),
    []
  );

  const visibleTemples = useMemo(() => {
    if (destinationFilter === "all") return DEMO_TEMPLE_GUIDES;
    return DEMO_TEMPLE_GUIDES.filter((t) => t.destination === destinationFilter);
  }, [destinationFilter]);

  const getLinkedPlace = (guide: DemoTempleGuide) =>
    MOCK_PLACES.find((p) => p.id === guide.placeId) ?? null;

  const handleDirections = async (guide: DemoTempleGuide) => {
    const place = getLinkedPlace(guide);
    const res = await openDirectionsWithPermission({
      placeName: guide.name,
      destination: guide.destination,
      address: place?.address,
      coordinates: place?.coordinates,
    });
    setStatusMessage({ tone: "info", text: res.message });
  };

  const handleAddToDay = async (guide: DemoTempleGuide) => {
    if (!targetTrip) {
      setStatusMessage({
        tone: "warning",
        text: "Create or save a trip in Trip Planner before adding a temple stop.",
      });
      return;
    }

    const place = getLinkedPlace(guide);
    if (!place) return;

    const added = addPlaceToTripDay(targetTrip, effectiveDay, place);
    if (!added.added) {
      setStatusMessage({ tone: "warning", text: added.message });
      return;
    }

    setBusyId(guide.id);
    const res = await saveTrip(added.trip);
    setBusyId(null);

    if (!res.ok) {
      setStatusMessage({ tone: "warning", text: res.message });
      return;
    }

    setStatusMessage({
      tone: "success",
      text: `Added "${guide.name}" to ${targetTrip.destination} — Day ${effectiveDay}.`,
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
                  Temple &amp; Darshan Guide
                </h1>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-950">
                  Sample Reference Info
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Darshan windows, aarti notes, dress code, and locker reminders.
                Always confirm current timings with official temple trusts
                before visiting.
              </p>
            </div>

            {targetTrip ? (
              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                <div>
                  <label
                    htmlFor="temples-target-trip"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Target Trip
                  </label>
                  <select
                    id="temples-target-trip"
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
                    htmlFor="temples-target-day"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Target Day
                  </label>
                  <select
                    id="temples-target-day"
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
                className="inline-flex min-h-10 items-center rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Plan a Trip First
              </Link>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={destinationFilter === "all"}
              onClick={() => setDestinationFilter("all")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                destinationFilter === "all"
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              All Destinations
            </button>
            {destinations.map((dest) => (
              <button
                key={dest}
                type="button"
                aria-pressed={destinationFilter === dest}
                onClick={() => setDestinationFilter(dest)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  destinationFilter === dest
                    ? "bg-teal-700 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {dest}
              </button>
            ))}
          </div>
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

        <section className="grid gap-5 md:grid-cols-2">
          {visibleTemples.map((guide) => {
            const linkedPlace = getLinkedPlace(guide);
            const isSaved = savedPlaceIds.includes(guide.placeId);
            const alreadyInDay =
              targetDayObj && linkedPlace
                ? isPlaceInDay(targetDayObj, linkedPlace)
                : false;

            return (
              <article
                key={guide.id}
                className="flex flex-col justify-between rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-800 ring-1 ring-orange-200">
                        {guide.destination}
                      </span>
                      <h2 className="mt-2 text-lg font-bold text-stone-900">
                        {guide.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleSavePlace(guide.placeId)}
                      className={`inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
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

                  <div className="mt-4 space-y-2.5 rounded-2xl bg-stone-50 p-3.5 text-xs">
                    <div>
                      <p className="flex items-center gap-1.5 font-semibold text-stone-700">
                        <Clock className="h-3.5 w-3.5 text-teal-700" />
                        Sample Darshan Hours
                      </p>
                      <p className="mt-0.5 text-stone-800">
                        {guide.sampleDarshanHours}
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1.5 font-semibold text-stone-700">
                        <Sparkles className="h-3.5 w-3.5 text-amber-700" />
                        Sample Aarti Windows
                      </p>
                      <p className="mt-0.5 text-stone-800">
                        {guide.sampleAartiTimes}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-stone-700">Dress Code</p>
                      <p className="mt-0.5 text-stone-700">{guide.dressCode}</p>
                    </div>
                  </div>

                  <ul className="mt-3 space-y-1.5 text-xs text-stone-600">
                    {guide.etiquetteAndFacilities.map((note) => (
                      <li key={note} className="flex gap-2">
                        <span className="text-orange-700" aria-hidden="true">
                          •
                        </span>
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => void handleDirections(guide)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    <Navigation className="h-3.5 w-3.5 text-teal-700" />
                    Directions
                  </button>

                  <button
                    type="button"
                    disabled={!targetTrip || alreadyInDay || busyId === guide.id}
                    onClick={() => void handleAddToDay(guide)}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                      !targetTrip || alreadyInDay
                        ? "cursor-not-allowed bg-stone-100 text-stone-600 ring-1 ring-stone-200"
                        : "bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60"
                    }`}
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    {alreadyInDay
                      ? `In Day ${effectiveDay}`
                      : busyId === guide.id
                      ? "Adding..."
                      : `Add to Day ${effectiveDay}`}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </AppShell>
  );
}
