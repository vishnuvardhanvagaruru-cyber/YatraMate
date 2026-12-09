"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bookmark,
  CalendarPlus,
  Info,
  Navigation,
  Search,
  SlidersHorizontal,
  UtensilsCrossed,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { DEMO_FOOD_GUIDES, MOCK_PLACES } from "@/data/mockData";
import { openDirectionsWithPermission } from "@/lib/maps";
import { addPlaceToTripDay, isPlaceInDay } from "@/lib/trips";
import type { DemoFoodGuide } from "@/types/travel";

export function FoodView() {
  const {
    trips,
    savedPlaceIds,
    travelPreferences: preferences,
    saveTrip,
    toggleSavePlace,
  } = useYatraMate();
  const [query, setQuery] = useState("");
  const [tagFilter, setTagFilter] = useState<string>("all");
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

  const prefersVegetarian =
    preferences.foodPreference === "Vegetarian" ||
    preferences.foodPreference === "Vegan-Friendly";

  const filteredFood = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = DEMO_FOOD_GUIDES.filter((item) => {
      if (
        tagFilter !== "all" &&
        !item.dietaryTags.includes(
          tagFilter as DemoFoodGuide["dietaryTags"][number]
        )
      ) {
        return false;
      }
      if (
        q &&
        !`${item.name} ${item.destination} ${item.signatureDishes.join(" ")}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (prefersVegetarian && tagFilter === "all") {
      return [...list].sort((a, b) => {
        const aVeg = a.dietaryTags.includes("Vegetarian") ? 1 : 0;
        const bVeg = b.dietaryTags.includes("Vegetarian") ? 1 : 0;
        return bVeg - aVeg;
      });
    }
    return list;
  }, [prefersVegetarian, query, tagFilter]);

  const getLinkedPlace = (guide: DemoFoodGuide) =>
    MOCK_PLACES.find((p) => p.id === guide.placeId) ?? null;

  const handleDirections = async (guide: DemoFoodGuide) => {
    const place = getLinkedPlace(guide);
    const res = await openDirectionsWithPermission({
      placeName: guide.name,
      destination: guide.destination,
      address: place?.address,
      coordinates: place?.coordinates,
    });
    setStatusMessage({ tone: "info", text: res.message });
  };

  const handleAddToDay = async (guide: DemoFoodGuide) => {
    if (!targetTrip) {
      setStatusMessage({
        tone: "warning",
        text: "Create or save a trip in Trip Planner before adding a dining stop.",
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
                  Food &amp; Dining Guide
                </h1>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-950">
                  Sample Guide — Verify Locally
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Regional dishes, dietary tags, sample budget ranges, and hygiene
                notes. No table reservations or food delivery orders are placed.
              </p>
            </div>

            {targetTrip ? (
              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                <div>
                  <label
                    htmlFor="food-target-trip"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Target Trip
                  </label>
                  <select
                    id="food-target-trip"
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
                    htmlFor="food-target-day"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Target Day
                  </label>
                  <select
                    id="food-target-day"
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

          <div className="mt-4 grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <label htmlFor="food-search" className="sr-only">
                Search food stops or dishes
              </label>
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
              <input
                id="food-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search dishes, cities, thali, chaat..."
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:col-span-6">
              {["all", "Vegetarian", "Street Food", "Sit-Down"].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={tagFilter === tag}
                  onClick={() => setTagFilter(tag)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    tagFilter === tag
                      ? "bg-teal-700 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {tag === "all" ? "All Dining" : tag}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50/70 px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-stone-700">
              <SlidersHorizontal className="h-3.5 w-3.5 text-teal-700" />
              <span>
                Profile food preference:{" "}
                <strong className="text-stone-900">
                  {preferences.foodPreference}
                </strong>
                {prefersVegetarian
                  ? " — Vegetarian spots prioritized first."
                  : ""}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {prefersVegetarian && tagFilter !== "Vegetarian" && (
                <button
                  type="button"
                  onClick={() => setTagFilter("Vegetarian")}
                  className="font-semibold text-teal-700 hover:text-teal-800"
                >
                  Filter Vegetarian Only
                </button>
              )}
              <Link
                href="/profile"
                className="font-semibold text-stone-700 hover:text-stone-900"
              >
                Update in Profile
              </Link>
            </div>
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

        {filteredFood.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm font-semibold text-stone-700">
            No food stops match your search or dietary filter.
          </section>
        ) : (
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredFood.map((guide) => {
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
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200">
                        <UtensilsCrossed className="h-3 w-3" />
                        {guide.destination}
                      </span>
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

                    <h2 className="mt-3 text-base font-bold text-stone-900">
                      {guide.name}
                    </h2>
                    <p className="mt-1 text-xs font-semibold text-stone-700">
                      {guide.typicalPriceNote}
                    </p>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {guide.dietaryTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-lg bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 rounded-2xl bg-stone-50 p-3 text-xs">
                      <p className="font-semibold text-stone-800">
                        Signature Dishes
                      </p>
                      <p className="mt-0.5 text-stone-600">
                        {guide.signatureDishes.join(" · ")}
                      </p>
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-stone-600">
                      {guide.hygieneAndTimingTip}
                    </p>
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
        )}
      </div>
    </AppShell>
  );
}
