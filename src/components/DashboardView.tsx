"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Bell,
  Bot,
  Calendar,
  Cloud,
  CloudSun,
  Compass,
  Info,
  Landmark,
  Lock,
  MapPin,
  Plus,
  Route,
  ShieldAlert,
  Ticket,
  UserCheck,
  Users,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { OsmPlacesSuggestionsPanel } from "@/components/OsmPlacesSuggestionsPanel";
import { useYatraMate } from "@/components/YatraMateProvider";
import { CATEGORY_META } from "@/data/mockData";
import { addDaysToDateString, formatInr, formatLocalDate } from "@/lib/date";
import { openDirectionsWithPermission } from "@/lib/maps";
import {
  calculatePlannedActivitiesCost,
  countPlannedActivities,
} from "@/lib/trips";
import type { Place } from "@/types/travel";

export function DashboardView() {
  const {
    trips,
    savedPlaceIds,
    personalSafetyContacts,
    syncMode,
    authLoading,
    cloudLoading,
    cloudError,
    pendingLocalTrips,
    toggleSavePlace,
  } = useYatraMate();

  const isLoadingCloud = syncMode === "cloud" && (authLoading || cloudLoading);

  const [directionsNotice, setDirectionsNotice] = useState<string | null>(null);

  const activeTrip = trips[0] ?? null;
  const endDate = activeTrip
    ? addDaysToDateString(activeTrip.startDate, Math.max(0, activeTrip.days - 1))
    : "";
  const totalStops = activeTrip ? countPlannedActivities(activeTrip) : 0;
  const plannedSpend = activeTrip ? calculatePlannedActivitiesCost(activeTrip) : 0;

  const handleToggleSavePlace = async (placeId: string) => {
    const res = await toggleSavePlace(placeId);
    if (!res.ok && res.message) {
      setDirectionsNotice(res.message);
    }
  };

  const handleDirectionsTap = async (place: Place) => {
    const result = await openDirectionsWithPermission({
      placeName: place.name,
      destination: place.destination,
      address: place.address,
      coordinates: place.coordinates,
    });
    setDirectionsNotice(result.message);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Hero / Header */}
        <section className="dashboard-hero rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <p className="workspace-eyebrow">Travel workspace</p>
              <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-200">
                <Cloud className="h-3.5 w-3.5" />
                {syncMode === "cloud"
                  ? "Cloud Sync Active"
                  : "Saved in Browser · Sign in for Cloud Sync"}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                Plan your next journey calmly
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-stone-600 sm:text-base">
                Organize day-by-day plans, track estimated trip budgets, save places
                without duplicates, and launch Google Maps directions only when you
                tap.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <Link
                href="/planner?mode=new"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Plan New Trip
              </Link>
              {activeTrip && (
                <Link
                  href={`/planner?tripId=${encodeURIComponent(activeTrip.id)}`}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
                >
                  Edit Active Trip
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
        </section>

        {cloudError && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 sm:text-sm"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{cloudError}</span>
          </div>
        )}

        {syncMode === "cloud" && pendingLocalTrips.length > 0 && (
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:text-sm">
            <span>
              You have{" "}
              <strong>
                {pendingLocalTrips.length} local{" "}
                {pendingLocalTrips.length === 1 ? "trip" : "trips"}
              </strong>{" "}
              waiting in browser storage.
            </span>
            <Link
              href="/trips"
              className="inline-flex items-center gap-1.5 font-semibold text-amber-900 underline-offset-2 hover:underline"
            >
              Review &amp; Import in Saved Trips
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {/* Key Stats */}
        <section
          aria-label="Trip summary metrics"
          className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
        >
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-stone-500">
              <span>Saved Trips</span>
              <MapPin className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-stone-900">{trips.length}</p>
            <p className="mt-1 text-xs text-stone-500">
              {syncMode === "cloud" ? "Synced across devices" : "Stored in browser"}
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-stone-500">
              <span>Active Start Date</span>
              <Calendar className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-2 text-base font-bold text-stone-900 sm:text-lg">
              {activeTrip ? formatLocalDate(activeTrip.startDate) : "—"}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              {activeTrip ? `${activeTrip.days} days planned` : "No trip selected"}
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-stone-500">
              <span>Travelers</span>
              <Users className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-stone-900">
              {activeTrip ? activeTrip.travelers : 0}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              {totalStops} itinerary {totalStops === 1 ? "stop" : "stops"}
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-stone-500">
              <span>Trip Budget</span>
              <Wallet className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-2 text-xl font-bold text-stone-900 sm:text-2xl">
              {activeTrip ? formatInr(activeTrip.budget) : "₹0"}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Stops est.: {formatInr(plannedSpend)}
            </p>
          </div>
        </section>

        {/* Quick Trip Tools */}
        <section
          aria-label="Trip planning tools"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          <Link
            href="/budget"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Wallet className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">Budget Planner</p>
                <p className="text-xs text-stone-500">Category breakdown &amp; extras</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>

          <Link
            href="/route-map"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Route className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">Route Map</p>
                <p className="text-xs text-stone-500">Ordered stops &amp; OSM preview</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>

          <Link
            href="/weather"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
                <CloudSun className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">Weather Guide</p>
                <p className="text-xs text-stone-500">Live 3-day WeatherAPI forecast</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>

          <Link
            href="/temples"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-800">
                <Landmark className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">Temple &amp; Darshan</p>
                <p className="text-xs text-stone-500">Live Geoapify temple search</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>

          <Link
            href="/food"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
                <UtensilsCrossed className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">Food &amp; Dining</p>
                <p className="text-xs text-stone-500">Regional dishes &amp; tips</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>

          <Link
            href="/assistant"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Bot className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">Travel Assistant</p>
                <p className="text-xs text-stone-500">Free local smart planner</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>

          <Link
            href="/guides"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <UserCheck className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">Guide Contacts</p>
                <p className="text-xs text-stone-500">Personal notes &amp; NIDHI+ links</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>

          <Link
            href="/tickets"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Ticket className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">Travel Bookings</p>
                <p className="text-xs text-stone-500">Booking notes &amp; IRCTC links</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>

          <Link
            href="/journeys"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Compass className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">My Journeys</p>
                <p className="text-xs text-stone-500">Upcoming, past &amp; drafts</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>

          <Link
            href="/notifications"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/20"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Bell className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-stone-900">Notifications</p>
                <p className="text-xs text-stone-500">Trip date &amp; budget reminders</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>
        </section>

        {/* Active Trip + Saved Trips Grid */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Active Trip Overview */}
          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-7">
            {activeTrip ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
                        Active Trip
                      </span>
                      {activeTrip.isSaved && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                          <Lock className="h-3 w-3" />
                          Destination Locked
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-xl font-bold text-stone-900">
                      {activeTrip.destination}
                    </h2>
                    <p className="mt-1 text-sm text-stone-600">
                      {formatLocalDate(activeTrip.startDate)} →{" "}
                      {formatLocalDate(endDate)} ({activeTrip.days}{" "}
                      {activeTrip.days === 1 ? "day" : "days"})
                    </p>
                  </div>

                  <Link
                    href={`/planner?tripId=${encodeURIComponent(activeTrip.id)}`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800"
                  >
                    Open Planner
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="mt-5 space-y-3">
                  {activeTrip.itinerary.map((day) => {
                    const dayDate = addDaysToDateString(
                      activeTrip.startDate,
                      day.dayNumber - 1
                    );
                    return (
                      <div
                        key={day.dayNumber}
                        className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-stone-900">
                            Day {day.dayNumber}: {day.title}
                          </p>
                          <span className="text-xs font-medium text-stone-500">
                            {formatLocalDate(dayDate, {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                            })}
                          </span>
                        </div>
                        {day.activities.length > 0 ? (
                          <ul className="mt-2 space-y-1.5">
                            {day.activities.map((act) => (
                              <li
                                key={act.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-700"
                              >
                                <span className="font-medium">
                                  <span className="text-stone-400">
                                    {act.timeSlot}
                                  </span>{" "}
                                  · {act.title}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                                    CATEGORY_META[act.category].badgeClass
                                  }`}
                                >
                                  {CATEGORY_META[act.category].label}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-xs text-stone-500">
                            No stops added yet for this day.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : isLoadingCloud ? (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-stone-700">
                  Loading your cloud trips...
                </p>
              </div>
            ) : (
              <div className="py-10 text-center">
                <p className="text-base font-bold text-stone-900">
                  No trips planned yet
                </p>
                <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                  {syncMode === "cloud" && pendingLocalTrips.length > 0
                    ? "Create a new trip, explore live places, or import your browser trips in Saved Trips."
                    : "Create your first trip in the Trip Planner, or explore live places around any destination."}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/planner?mode=new"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Plus className="h-4 w-4" />
                    Create a Trip
                  </Link>
                  <Link
                    href="/explore"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    <Compass className="h-4 w-4 text-teal-700" />
                    Explore Places
                  </Link>
                  {syncMode === "cloud" && pendingLocalTrips.length > 0 && (
                    <Link
                      href="/trips"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Import Saved Trips
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Saved Trips & Safety Demo Notice */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-stone-900">
                  {syncMode === "cloud" ? "Cloud Saved Trips" : "Saved Trips"}
                </h2>
                <Link
                  href="/trips"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  View All
                </Link>
              </div>

              <div className="mt-4 space-y-3">
                {trips.slice(0, 4).map((trip) => (
                  <Link
                    key={trip.id}
                    href={`/planner?tripId=${encodeURIComponent(trip.id)}`}
                    className="flex items-center justify-between rounded-2xl border border-stone-200 p-3.5 transition hover:border-teal-300 hover:bg-teal-50/30"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-stone-900">
                          {trip.destination}
                        </p>
                        {trip.isSaved && (
                          <Lock
                            className="h-3.5 w-3.5 shrink-0 text-stone-400"
                            aria-label="Destination locked"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {formatLocalDate(trip.startDate)} · {trip.days}d ·{" "}
                        {trip.travelers} travelers
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-stone-900">
                        {formatInr(trip.budget)}
                      </p>
                      <p className="text-[11px] font-medium text-teal-700">Edit</p>
                    </div>
                  </Link>
                ))}

                {trips.length === 0 && (
                  <p className="text-xs text-stone-500">
                    No saved trips yet. Create a trip in Trip Planner or explore
                    places first.
                  </p>
                )}
              </div>
            </div>

            {/* Official Helplines & Personal Emergency Contacts */}
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                  <ShieldAlert className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-stone-900">
                    Official Helplines &amp; Your Contacts
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600">
                    Official India numbers: <strong>112</strong> National
                    Emergency · <strong>100</strong> Police · <strong>101</strong>{" "}
                    Fire · <strong>102</strong> Ambulance · <strong>108</strong>{" "}
                    Disaster Management · <strong>1363</strong> or{" "}
                    <strong>1800-11-1363</strong> Tourist Helpline. YatraMate is a
                    planning tool only and does not dispatch emergency help.
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-stone-100 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                  Your Personal Emergency Contacts
                </p>
                {personalSafetyContacts.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No personal emergency contacts saved yet. Add trusted family,
                    accommodation, or local contacts in the Safety Center.
                  </p>
                ) : (
                  personalSafetyContacts.slice(0, 3).map((contact) => (
                    <div
                      key={contact.id}
                      className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-stone-900">
                          {contact.label}
                        </span>
                        <span className="font-semibold text-teal-800">
                          {contact.contactDetail}
                        </span>
                      </div>
                      {contact.note && (
                        <p className="mt-1 text-[11px] text-stone-600">
                          {contact.note}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>

              <Link
                href="/safety"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                Open Safety Center &amp; manage contacts
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* User-Triggered Live OpenStreetMap Place Discovery */}
        {directionsNotice && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-900"
          >
            <Info className="h-4 w-4 shrink-0" />
            <span>{directionsNotice}</span>
          </div>
        )}

        <OsmPlacesSuggestionsPanel
          title="Live Place Discovery"
          subtitle="Search real mapped places around your destination on click. Browser location is requested only if you tap Directions."
          defaultDestination={activeTrip?.destination ?? ""}
          savedPlaceIds={savedPlaceIds}
          onToggleSavePlace={handleToggleSavePlace}
          onDirections={handleDirectionsTap}
          layout="grid"
          rightHeaderSlot={
            <Link
              href="/explore"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800"
            >
              <Compass className="h-4 w-4" />
              Open Place Explorer
              <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      </div>
    </AppShell>
  );
}
