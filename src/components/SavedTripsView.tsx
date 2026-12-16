"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Calendar,
  Cloud,
  Info,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  UploadCloud,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { addDaysToDateString, formatInr, formatLocalDate } from "@/lib/date";
import { countPlannedActivities } from "@/lib/trips";

export function SavedTripsView() {
  const {
    syncMode,
    supabaseConfigured,
    authLoading,
    cloudLoading,
    cloudError,
    trips,
    pendingLocalTrips,
    removeTrip,
    importPendingLocalTrips,
    refreshCloudData,
  } = useYatraMate();

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    tone: "success" | "warning" | "info";
    text: string;
  } | null>(null);

  const handleDelete = async (tripId: string) => {
    const res = await removeTrip(tripId);
    setConfirmDeleteId(null);
    setStatusNotice({
      tone: res.ok ? "success" : "warning",
      text: res.message,
    });
  };

  const handleImport = async () => {
    setImporting(true);
    const res = await importPendingLocalTrips();
    setImporting(false);
    setStatusNotice({
      tone: res.failedCount > 0 ? "warning" : "success",
      text: res.message,
    });
  };

  const isLoadingCloud = syncMode === "cloud" && (authLoading || cloudLoading);

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  Saved Trips
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    syncMode === "cloud"
                      ? "bg-teal-50 text-teal-800 ring-1 ring-teal-200"
                      : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5" />
                  {syncMode === "cloud" ? "Cloud Synced" : "Local Browser Mode"}
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                {syncMode === "cloud"
                  ? "Synced via ym2_trips with version-checked updates. Saved destinations remain locked."
                  : "Stored locally in this browser. Sign in to sync trips across your devices."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {syncMode === "cloud" && (
                <button
                  type="button"
                  disabled={cloudLoading}
                  onClick={() => void refreshCloudData()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${cloudLoading ? "animate-spin" : ""}`}
                  />
                  Refresh
                </button>
              )}
              <Link
                href="/planner?mode=new"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Plan New Trip
              </Link>
            </div>
          </div>
        </section>

        {(statusNotice || cloudError) && (
          <div
            role="status"
            className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium sm:text-sm ${
              cloudError || statusNotice?.tone === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : statusNotice?.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-sky-200 bg-sky-50 text-sky-900"
            }`}
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{cloudError ?? statusNotice?.text}</span>
          </div>
        )}

        {/* Explicit, retry-safe Local-to-Cloud Import Banner */}
        {syncMode === "cloud" && pendingLocalTrips.length > 0 && (
          <section className="rounded-3xl border border-amber-200 bg-amber-50/80 p-5 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-amber-950 sm:text-base">
                  Import {pendingLocalTrips.length} Local{" "}
                  {pendingLocalTrips.length === 1 ? "Trip" : "Trips"} to Your
                  Account
                </h2>
                <p className="mt-1 text-xs text-amber-900">
                  Pending locally:{" "}
                  {pendingLocalTrips.map((t) => t.destination).join(", ")}. Safe to
                  retry — uses deterministic IDs and never overwrites existing
                  cloud trips.
                </p>
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleImport()}
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-950 disabled:opacity-60"
              >
                <UploadCloud className="h-4 w-4" />
                {importing ? "Importing..." : "Import Local Trips"}
              </button>
            </div>
          </section>
        )}

        {syncMode === "demo" && (
          <section className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-stone-600 sm:text-sm">
                {supabaseConfigured
                  ? "Sign in with your Supabase account to access and sync trips across devices."
                  : "Supabase auth is not configured here — trips created in this browser stay saved locally."}
              </p>
              <Link
                href="/login"
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                {supabaseConfigured ? "Sign In to Sync" : "View Sync Setup"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>
        )}

        {/* Trips Grid */}
        {isLoadingCloud && trips.length === 0 ? (
          <section className="rounded-3xl border border-stone-200 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-stone-700">
              Loading your cloud trips...
            </p>
          </section>
        ) : trips.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <p className="text-base font-semibold text-stone-900">
              No saved trips yet
            </p>
            <p className="mt-1 text-sm text-stone-500">
              {syncMode === "cloud"
                ? "Create a new trip or import any trips saved in this browser."
                : "Create your first trip in the Trip Planner or explore live places around India."}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <Link
                href="/planner?mode=new"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Create a Trip
              </Link>
              <Link
                href="/explore"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                Explore Places
              </Link>
            </div>
          </section>
        ) : (
          <section className="grid gap-4 md:grid-cols-2">
            {trips.map((trip) => {
              const endDate = addDaysToDateString(
                trip.startDate,
                Math.max(0, trip.days - 1)
              );
              const stopsCount = countPlannedActivities(trip);

              return (
                <article
                  key={trip.id}
                  className="flex flex-col justify-between rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                            <Lock className="h-3 w-3" />
                            Destination Locked
                          </span>
                          {syncMode === "cloud" && (
                            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                              v{trip.version}
                            </span>
                          )}
                        </div>
                        <h2 className="mt-2 text-lg font-bold text-stone-900">
                          {trip.destination}
                        </h2>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-2xl bg-stone-50 p-3 text-xs sm:grid-cols-3">
                      <div>
                        <p className="flex items-center gap-1 text-stone-500">
                          <Calendar className="h-3.5 w-3.5 text-teal-700" />
                          Dates
                        </p>
                        <p className="mt-1 font-semibold text-stone-900">
                          {formatLocalDate(trip.startDate, {
                            day: "numeric",
                            month: "short",
                          })}{" "}
                          –{" "}
                          {formatLocalDate(endDate, {
                            day: "numeric",
                            month: "short",
                          })}
                        </p>
                      </div>
                      <div>
                        <p className="flex items-center gap-1 text-stone-500">
                          <Users className="h-3.5 w-3.5 text-teal-700" />
                          Group
                        </p>
                        <p className="mt-1 font-semibold text-stone-900">
                          {trip.travelers}{" "}
                          {trip.travelers === 1 ? "traveler" : "travelers"} ·{" "}
                          {trip.days}d
                        </p>
                      </div>
                      <div>
                        <p className="flex items-center gap-1 text-stone-500">
                          <Wallet className="h-3.5 w-3.5 text-teal-700" />
                          Budget
                        </p>
                        <p className="mt-1 font-semibold text-stone-900">
                          {formatInr(trip.budget)}
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-stone-500">
                      {stopsCount} planned {stopsCount === 1 ? "stop" : "stops"}{" "}
                      across {trip.days} {trip.days === 1 ? "day" : "days"}.
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3.5">
                    <Link
                      href={`/planner?tripId=${encodeURIComponent(trip.id)}`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
                    >
                      Open in Planner
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>

                    {confirmDeleteId === trip.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDelete(trip.id)}
                          className="min-h-9 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-9 rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs font-medium text-stone-700"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(trip.id)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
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
