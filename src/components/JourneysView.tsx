"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Calendar,
  Compass,
  Lock,
  Plus,
  Ticket,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StorageScopeBadge } from "@/components/StorageScopeBadge";
import { useYatraMate } from "@/components/YatraMateProvider";
import {
  addDaysToDateString,
  formatInr,
  formatLocalDate,
  getTodayDateString,
  parseLocalDate,
} from "@/lib/date";
import { countPlannedActivities } from "@/lib/trips";

type JourneyFilter = "all" | "upcoming" | "past" | "draft";

export function JourneysView() {
  const {
    trips,
    pendingLocalTrips,
    bookingRecords,
    guideContacts,
    extraStorageScope,
    syncMode,
    authLoading,
    cloudLoading,
  } = useYatraMate();

  const [filter, setFilter] = useState<JourneyFilter>("all");
  const todayStr = getTodayDateString();
  const todayDate = parseLocalDate(todayStr);
  const isLoadingCloud = syncMode === "cloud" && (authLoading || cloudLoading);

  const categorizedTrips = useMemo(() => {
    const items = trips.map((trip) => {
      const endDateStr = addDaysToDateString(
        trip.startDate,
        Math.max(0, trip.days - 1)
      );
      const startDateObj = parseLocalDate(trip.startDate);
      const endDateObj = parseLocalDate(endDateStr);

      let bucket: "upcoming" | "past" | "draft" = "upcoming";
      let timingLabel = "Upcoming";

      if (!trip.isSaved) {
        bucket = "draft";
        timingLabel = "Unsaved Draft";
      } else if (todayDate && endDateObj && endDateObj < todayDate) {
        bucket = "past";
        timingLabel = "Past Trip";
      } else if (
        todayDate &&
        startDateObj &&
        endDateObj &&
        startDateObj <= todayDate &&
        endDateObj >= todayDate
      ) {
        bucket = "upcoming";
        timingLabel = "Ongoing Now";
      } else if (todayDate && startDateObj) {
        const diffDays = Math.round(
          (startDateObj.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24)
        );
        timingLabel =
          diffDays === 1 ? "Starts tomorrow" : `Starts in ${diffDays} days`;
      }

      return {
        trip,
        endDateStr,
        bucket,
        timingLabel,
      };
    });

    items.sort((a, b) => a.trip.startDate.localeCompare(b.trip.startDate));
    return items;
  }, [todayDate, trips]);

  const counts = useMemo(() => {
    return {
      all: categorizedTrips.length + (syncMode === "cloud" ? pendingLocalTrips.length : 0),
      upcoming: categorizedTrips.filter((i) => i.bucket === "upcoming").length,
      past: categorizedTrips.filter((i) => i.bucket === "past").length,
      draft:
        categorizedTrips.filter((i) => i.bucket === "draft").length +
        (syncMode === "cloud" ? pendingLocalTrips.length : 0),
    };
  }, [categorizedTrips, pendingLocalTrips.length, syncMode]);

  const visibleTrips = useMemo(() => {
    if (filter === "all") return categorizedTrips;
    return categorizedTrips.filter((item) => item.bucket === filter);
  }, [categorizedTrips, filter]);

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                My Journeys
              </h1>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Chronological timeline of upcoming, past, and draft trips, plus
                your locally simulated guide and ticket items.
              </p>
            </div>

            <Link
              href="/planner?mode=new"
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Plan New Journey
            </Link>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {(
              [
                { id: "all", label: `All (${counts.all})` },
                { id: "upcoming", label: `Upcoming (${counts.upcoming})` },
                { id: "past", label: `Past (${counts.past})` },
                { id: "draft", label: `Drafts (${counts.draft})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  filter === tab.id
                    ? "bg-teal-700 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {/* Local Drafts Pending Import (when in Cloud Mode) */}
        {syncMode === "cloud" &&
          pendingLocalTrips.length > 0 &&
          (filter === "all" || filter === "draft") && (
            <section className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-950">
                    Local Browser Drafts
                  </span>
                  <h2 className="mt-1.5 text-sm font-bold text-amber-950">
                    {pendingLocalTrips.length} local{" "}
                    {pendingLocalTrips.length === 1 ? "trip" : "trips"} not yet
                    imported to cloud
                  </h2>
                  <p className="mt-0.5 text-xs text-amber-900">
                    {pendingLocalTrips.map((t) => t.destination).join(" · ")}
                  </p>
                </div>
                <Link
                  href="/trips"
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-950"
                >
                  Review &amp; Import
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>
          )}

        {/* Journey Timeline */}
        {isLoadingCloud && trips.length === 0 ? (
          <section className="rounded-3xl border border-stone-200 bg-white p-10 text-center text-sm font-semibold text-stone-700">
            Loading your journeys...
          </section>
        ) : visibleTrips.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <Compass className="mx-auto h-7 w-7 text-stone-400" />
            <p className="mt-2 text-sm font-bold text-stone-900">
              No trips in this timeline view
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Switch tabs above or start a new trip in Trip Planner.
            </p>
          </section>
        ) : (
          <section className="space-y-4">
            {visibleTrips.map(({ trip, endDateStr, bucket, timingLabel }) => {
              const stops = countPlannedActivities(trip);
              return (
                <article
                  key={trip.id}
                  className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            bucket === "past"
                              ? "bg-stone-100 text-stone-700"
                              : bucket === "draft"
                              ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
                              : "bg-teal-50 text-teal-800 ring-1 ring-teal-200"
                          }`}
                        >
                          {timingLabel}
                        </span>
                        {trip.isSaved && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700">
                            <Lock className="h-3 w-3" />
                            Destination Locked
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-stone-900">
                        {trip.destination}
                      </h2>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/route-map`}
                        className="inline-flex min-h-9 items-center rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        Route Map
                      </Link>
                      <Link
                        href={`/planner?tripId=${encodeURIComponent(trip.id)}`}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
                      >
                        Open Planner
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-2xl bg-stone-50 p-3 text-xs sm:grid-cols-4">
                    <div>
                      <p className="flex items-center gap-1 text-stone-500">
                        <Calendar className="h-3.5 w-3.5 text-teal-700" />
                        Dates
                      </p>
                      <p className="mt-0.5 font-semibold text-stone-900">
                        {formatLocalDate(trip.startDate)} →{" "}
                        {formatLocalDate(endDateStr, {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1 text-stone-500">
                        <Users className="h-3.5 w-3.5 text-teal-700" />
                        Group &amp; Length
                      </p>
                      <p className="mt-0.5 font-semibold text-stone-900">
                        {trip.days} {trip.days === 1 ? "day" : "days"} ·{" "}
                        {trip.travelers} travelers
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1 text-stone-500">
                        <Wallet className="h-3.5 w-3.5 text-teal-700" />
                        Budget
                      </p>
                      <p className="mt-0.5 font-semibold text-stone-900">
                        {formatInr(trip.budget)}
                      </p>
                    </div>
                    <div>
                      <p className="text-stone-500">Itinerary</p>
                      <p className="mt-0.5 font-semibold text-stone-900">
                        {stops} planned {stops === 1 ? "stop" : "stops"}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Personal Booking Notes & Guide Contacts Summary */}
        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Ticket className="h-4 w-4 text-teal-700" />
                <h2 className="text-sm font-bold text-stone-900">
                  My Travel Bookings ({bookingRecords.length})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <StorageScopeBadge scope={extraStorageScope} />
                <Link
                  href="/tickets"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Manage
                </Link>
              </div>
            </div>
            {bookingRecords.length === 0 ? (
              <p className="mt-2 text-xs text-stone-500">
                No booking or transit notes saved yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {bookingRecords.slice(0, 4).map((b) => (
                  <li
                    key={b.id}
                    className="rounded-2xl border border-stone-200 bg-stone-50 p-3"
                  >
                    <span className="rounded-full bg-stone-200/70 px-2 py-0.5 text-[10px] font-semibold uppercase text-stone-700">
                      Personal Record · {b.recordType}
                    </span>
                    <p className="mt-1 font-bold text-stone-900">
                      {b.title}
                      {b.referenceCode ? ` · Ref ${b.referenceCode}` : ""}
                    </p>
                    <p className="text-[11px] text-stone-600">
                      {b.fromCity && b.toCity
                        ? `${b.fromCity} → ${b.toCity} · `
                        : ""}
                      {formatLocalDate(b.eventDate)} · {b.travelers}{" "}
                      {b.travelers === 1 ? "traveler" : "travelers"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-teal-700" />
                <h2 className="text-sm font-bold text-stone-900">
                  My Guide &amp; Host Contacts ({guideContacts.length})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <StorageScopeBadge scope={extraStorageScope} />
                <Link
                  href="/guides"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Manage
                </Link>
              </div>
            </div>
            {guideContacts.length === 0 ? (
              <p className="mt-2 text-xs text-stone-500">
                No personal guide or host contacts saved yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {guideContacts.slice(0, 4).map((g) => (
                  <li
                    key={g.id}
                    className="rounded-2xl border border-stone-200 bg-stone-50 p-3"
                  >
                    <span className="rounded-full bg-stone-200/70 px-2 py-0.5 text-[10px] font-semibold uppercase text-stone-700">
                      Personal Contact
                    </span>
                    <p className="mt-1 font-bold text-stone-900">{g.name}</p>
                    <p className="text-[11px] text-stone-600">
                      {g.destination}
                      {g.contactInfo ? ` · ${g.contactInfo}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
