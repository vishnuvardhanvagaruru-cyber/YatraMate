"use client";

import { OsmGeocodeButton } from "@/components/OsmGeocodeButton";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  Cloud,
  Info,
  Lock,
  Navigation,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import {
  CATEGORY_META,
  DESTINATION_SUGGESTIONS,
  MOCK_PLACES,
} from "@/data/mockData";
import { addDaysToDateString, formatInr, formatLocalDate } from "@/lib/date";
import { openDirectionsWithPermission } from "@/lib/maps";
import {
  addPlaceToTripDay,
  calculatePlannedActivitiesCost,
  createNewDraftTrip,
  isPlaceInDay,
  resizeItineraryDays,
} from "@/lib/trips";
import type { ItineraryActivity, Place, PlaceCategory, Trip } from "@/types/travel";

export function TripPlannerView() {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode");
  const tripIdParam = searchParams.get("tripId");

  return (
    <TripPlannerInner
      key={`${modeParam ?? ""}-${tripIdParam ?? ""}`}
      modeParam={modeParam}
      tripIdParam={tripIdParam}
    />
  );
}

function TripPlannerInner({
  modeParam,
  tripIdParam,
}: {
  modeParam: string | null;
  tripIdParam: string | null;
}) {
  const {
    trips,
    savedPlaceIds,
    profile,
    syncMode,
    authLoading,
    cloudLoading,
    cloudError,
    saveTrip,
    toggleSavePlace,
    refreshCloudData,
    resetLocalDemo,
  } = useYatraMate();

  const isLoadingCloud = syncMode === "cloud" && (authLoading || cloudLoading);

  const [editedTrip, setEditedTrip] = useState<Trip | null>(() =>
    modeParam === "new" ? createNewDraftTrip("", profile.defaultTravelers) : null
  );
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [saving, setSaving] = useState(false);
  const [conflictTrip, setConflictTrip] = useState<Trip | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "success" | "info" | "warning";
    text: string;
  } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<PlaceCategory | "all">(
    "all"
  );
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  // Custom activity form state
  const [customTitle, setCustomTitle] = useState("");
  const [customCategory, setCustomCategory] =
    useState<PlaceCategory>("attraction");
  const [customTime, setCustomTime] = useState("10:00");
  const [customCost, setCustomCost] = useState("0");
  const [customNotes, setCustomNotes] = useState("");
  const [customAddress, setCustomAddress] = useState<string | undefined>(
    undefined
  );
  const [customCoords, setCustomCoords] = useState<
    { lat: number; lng: number } | undefined
  >(undefined);

  const baseTrip = useMemo(() => {
    if (tripIdParam) {
      const matched = trips.find((t) => t.id === tripIdParam);
      if (matched) return matched;
    }
    return trips[0] ?? createNewDraftTrip("", profile.defaultTravelers);
  }, [profile.defaultTravelers, tripIdParam, trips]);

  const draft = editedTrip ?? baseTrip;

  const setDraft = (updater: Trip | ((prev: Trip) => Trip)) => {
    setEditedTrip((prev) => {
      const current = prev ?? baseTrip;
      return typeof updater === "function" ? updater(current) : updater;
    });
  };

  const activeDay = useMemo(
    () =>
      draft.itinerary.find((d) => d.dayNumber === selectedDay) ??
      draft.itinerary[0],
    [draft.itinerary, selectedDay]
  );

  const endDate = addDaysToDateString(
    draft.startDate,
    Math.max(0, draft.days - 1)
  );
  const plannedCost = calculatePlannedActivitiesCost(draft);

  const filteredPlaces = useMemo(() => {
    return MOCK_PLACES.filter((place) => {
      if (categoryFilter !== "all" && place.category !== categoryFilter) {
        return false;
      }
      if (showSavedOnly && !savedPlaceIds.includes(place.id)) {
        return false;
      }
      return true;
    });
  }, [categoryFilter, savedPlaceIds, showSavedOnly]);

  const handleSelectTrip = (trip: Trip) => {
    setEditedTrip(trip);
    setConflictTrip(null);
    setSelectedDay(1);
    setStatusMessage({
      tone: "info",
      text: `Loaded "${trip.destination}". Destination is locked because this trip is saved.`,
    });
  };

  const handleStartNewTrip = () => {
    setEditedTrip(createNewDraftTrip("", profile.defaultTravelers));
    setConflictTrip(null);
    setSelectedDay(1);
    setStatusMessage({
      tone: "info",
      text: "Started a new unsaved trip draft. Enter a destination before saving.",
    });
  };

  const handleDaysChange = (rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    const nextDays = Number.isNaN(parsed)
      ? 1
      : Math.max(1, Math.min(30, parsed));
    setDraft((prev) => ({
      ...prev,
      days: nextDays,
      itinerary: resizeItineraryDays(prev.itinerary, nextDays),
    }));
    if (selectedDay > nextDays) {
      setSelectedDay(nextDays);
    }
  };

  const handleSaveTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.destination.trim()) {
      setStatusMessage({
        tone: "warning",
        text: "Please enter a destination before saving your trip.",
      });
      return;
    }

    setSaving(true);
    setConflictTrip(null);
    const result = await saveTrip(draft);
    setSaving(false);

    if (result.ok && result.trip) {
      setEditedTrip(result.trip);
      setStatusMessage({
        tone: "success",
        text: result.message,
      });
      return;
    }

    if (result.conflict && result.latestTrip) {
      setConflictTrip(result.latestTrip);
    }

    setStatusMessage({
      tone: "warning",
      text: result.message,
    });
  };

  const handleReloadLatestCloud = () => {
    if (!conflictTrip) return;
    setEditedTrip(conflictTrip);
    setConflictTrip(null);
    setSelectedDay(1);
    setStatusMessage({
      tone: "info",
      text: `Reloaded latest cloud version (v${conflictTrip.version}) of "${conflictTrip.destination}".`,
    });
  };

  const handleUpdateDayField = (field: "title" | "notes", value: string) => {
    if (!activeDay) return;
    setDraft((prev) => ({
      ...prev,
      itinerary: prev.itinerary.map((day) =>
        day.dayNumber === activeDay.dayNumber ? { ...day, [field]: value } : day
      ),
    }));
  };

  const handleUpdateActivity = (
    activityId: string,
    patch: Partial<ItineraryActivity>
  ) => {
    if (!activeDay) return;
    setDraft((prev) => ({
      ...prev,
      itinerary: prev.itinerary.map((day) =>
        day.dayNumber === activeDay.dayNumber
          ? {
              ...day,
              activities: day.activities.map((act) =>
                act.id === activityId ? { ...act, ...patch } : act
              ),
            }
          : day
      ),
    }));
  };

  const handleRemoveActivity = (activityId: string) => {
    if (!activeDay) return;
    setDraft((prev) => ({
      ...prev,
      itinerary: prev.itinerary.map((day) =>
        day.dayNumber === activeDay.dayNumber
          ? {
              ...day,
              activities: day.activities.filter((act) => act.id !== activityId),
            }
          : day
      ),
    }));
    setStatusMessage({
      tone: "info",
      text: `Removed stop from Day ${activeDay.dayNumber}. Click Save to persist changes.`,
    });
  };

  const handleAddPlaceToDay = (place: Place) => {
    if (!activeDay) return;
    const result = addPlaceToTripDay(draft, activeDay.dayNumber, place);
    setDraft(result.trip);
    setStatusMessage({
      tone: result.added ? "success" : "warning",
      text: result.message,
    });
  };

  const handleAddCustomActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDay) return;
    const trimmedTitle = customTitle.trim();
    if (!trimmedTitle) {
      setStatusMessage({
        tone: "warning",
        text: "Enter a stop name before adding to the day plan.",
      });
      return;
    }

    const isDuplicate = activeDay.activities.some(
      (act) => act.title.trim().toLowerCase() === trimmedTitle.toLowerCase()
    );
    if (isDuplicate) {
      setStatusMessage({
        tone: "warning",
        text: `"${trimmedTitle}" is already in Day ${activeDay.dayNumber}. Duplicates are prevented.`,
      });
      return;
    }

    const parsedCost = Number.parseInt(customCost, 10);
    const newActivity: ItineraryActivity = {
      id: `act-custom-${Date.now()}`,
      placeId: null,
      title: trimmedTitle,
      category: customCategory,
      timeSlot: customTime || "10:00",
      notes: customNotes.trim(),
      estimatedCostInr: Number.isNaN(parsedCost) ? 0 : Math.max(0, parsedCost),
      address: customAddress,
      coordinates: customCoords,
    };

    setDraft((prev) => ({
      ...prev,
      itinerary: prev.itinerary.map((day) =>
        day.dayNumber === activeDay.dayNumber
          ? { ...day, activities: [...day.activities, newActivity] }
          : day
      ),
    }));

    setCustomTitle("");
    setCustomNotes("");
    setCustomCost("0");
    setCustomAddress(undefined);
    setCustomCoords(undefined);
    setStatusMessage({
      tone: "success",
      text: `Added "${trimmedTitle}" to Day ${activeDay.dayNumber}.`,
    });
  };

  const handleToggleSavePlace = async (placeId: string) => {
    const res = await toggleSavePlace(placeId);
    if (!res.ok && res.message) {
      setStatusMessage({ tone: "warning", text: res.message });
    }
  };

  const handleOpenDirections = async (options: {
    placeName: string;
    address?: string;
    coordinates?: { lat: number; lng: number };
  }) => {
    const res = await openDirectionsWithPermission({
      placeName: options.placeName,
      destination: draft.destination || "India",
      address: options.address,
      coordinates: options.coordinates,
    });
    setStatusMessage({
      tone: "info",
      text: res.message,
    });
  };

  const handleResetDemo = () => {
    resetLocalDemo();
    setEditedTrip(null);
    setSelectedDay(1);
    setStatusMessage({
      tone: "info",
      text: "Restored initial mock trips and saved places.",
    });
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Top Switcher */}
        <section className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  Trip Planner
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    syncMode === "cloud"
                      ? "bg-teal-50 text-teal-800 ring-1 ring-teal-200"
                      : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
                  }`}
                >
                  <Cloud className="h-3 w-3" />
                  {syncMode === "cloud" ? "Cloud Synced" : "Local Demo"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-stone-500 sm:text-sm">
                Create a new trip or edit a saved one. Once saved, the destination
                stays locked.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleStartNewTrip}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                New Trip
              </button>
              {syncMode === "cloud" ? (
                <button
                  type="button"
                  onClick={() => void refreshCloudData()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh Cloud
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Demo
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {trips.map((trip) => {
              const isSelected = draft.id === trip.id && draft.isSaved;
              return (
                <button
                  key={trip.id}
                  type="button"
                  onClick={() => handleSelectTrip(trip)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? "bg-stone-900 text-white"
                      : "border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <Lock className="h-3 w-3 opacity-75" />
                  {trip.destination}
                  {syncMode === "cloud" && (
                    <span className="opacity-70">· v{trip.version}</span>
                  )}
                </button>
              );
            })}
            {!draft.isSaved && (
              <span className="inline-flex min-h-9 items-center rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
                Unsaved Draft Trip
              </span>
            )}
          </div>
        </section>

        {conflictTrip && (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs text-rose-950 sm:flex-row sm:items-center sm:text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <div>
                <p className="font-bold">Cross-device edit conflict detected</p>
                <p className="mt-0.5 text-xs text-rose-900">
                  Another device saved version v{conflictTrip.version} of &ldquo;
                  {conflictTrip.destination}&rdquo;. Your local edits were not
                  overwritten.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReloadLatestCloud}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload Latest Cloud (v{conflictTrip.version})
            </button>
          </div>
        )}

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
            {statusMessage?.tone === "success" && !cloudError ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{cloudError ?? statusMessage?.text}</span>
          </div>
        )}

        {isLoadingCloud && trips.length === 0 && (
          <div
            role="status"
            className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-xs font-medium text-stone-600"
          >
            Loading your cloud trips...
          </div>
        )}

        {/* Trip Details Form */}
        <form
          onSubmit={handleSaveTrip}
          className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Trip Details
              </h2>
              {draft.isSaved && syncMode === "cloud" && (
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-600">
                  Cloud v{draft.version}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={saving || isLoadingCloud}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving
                ? "Saving..."
                : draft.isSaved
                ? "Save Changes"
                : "Save Trip"}
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {/* Destination (locked once saved) */}
            <div className="sm:col-span-2">
              <label
                htmlFor="trip-destination"
                className="flex items-center justify-between text-xs font-semibold text-stone-700"
              >
                <span>Destination</span>
                {draft.isSaved && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                    <Lock className="h-3 w-3" />
                    Locked after save
                  </span>
                )}
              </label>
              <input
                id="trip-destination"
                type="text"
                list="yatramate-destinations"
                value={draft.destination}
                disabled={draft.isSaved}
                readOnly={draft.isSaved}
                onChange={(e) => {
                  if (draft.isSaved) return;
                  setDraft((prev) => ({ ...prev, destination: e.target.value }));
                }}
                placeholder="e.g., Jaipur, Rajasthan"
                className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${
                  draft.isSaved
                    ? "cursor-not-allowed border-stone-200 bg-stone-100 text-stone-600"
                    : "border-stone-300 bg-white text-stone-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                }`}
              />
              <datalist id="yatramate-destinations">
                {DESTINATION_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
              <p className="mt-1 text-[11px] text-stone-500">
                {draft.isSaved
                  ? "Destination is permanent once saved. Click New Trip to plan elsewhere."
                  : "Pick a suggestion or type any city. Locking applies once you save."}
              </p>
            </div>

            {/* Start Date */}
            <div>
              <label
                htmlFor="trip-start-date"
                className="flex items-center gap-1.5 text-xs font-semibold text-stone-700"
              >
                <CalendarDays className="h-3.5 w-3.5 text-teal-700" />
                Start Date
              </label>
              <input
                id="trip-start-date"
                type="date"
                value={draft.startDate}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, startDate: e.target.value }))
                }
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
              <p className="mt-1 text-[11px] font-medium text-stone-600">
                {formatLocalDate(draft.startDate)} →{" "}
                {formatLocalDate(endDate, { day: "numeric", month: "short" })}
              </p>
            </div>

            {/* Number of Days & Travelers */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="trip-days"
                  className="block text-xs font-semibold text-stone-700"
                >
                  Days
                </label>
                <input
                  id="trip-days"
                  type="number"
                  min={1}
                  max={30}
                  value={draft.days}
                  onChange={(e) => handleDaysChange(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                />
              </div>

              <div>
                <label
                  htmlFor="trip-travelers"
                  className="flex items-center gap-1 text-xs font-semibold text-stone-700"
                >
                  <Users className="h-3.5 w-3.5 text-teal-700" />
                  Travelers
                </label>
                <input
                  id="trip-travelers"
                  type="number"
                  min={1}
                  max={20}
                  value={draft.travelers}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10);
                    setDraft((prev) => ({
                      ...prev,
                      travelers: Number.isNaN(parsed)
                        ? 1
                        : Math.max(1, Math.min(20, parsed)),
                    }));
                  }}
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                />
              </div>
            </div>

            {/* Budget */}
            <div>
              <label
                htmlFor="trip-budget"
                className="flex items-center gap-1 text-xs font-semibold text-stone-700"
              >
                <Wallet className="h-3.5 w-3.5 text-teal-700" />
                Budget (INR)
              </label>
              <input
                id="trip-budget"
                type="number"
                min={0}
                step={500}
                value={draft.budget}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  setDraft((prev) => ({
                    ...prev,
                    budget: Number.isNaN(parsed) ? 0 : Math.max(0, parsed),
                  }));
                }}
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
              <p className="mt-1 text-[11px] text-stone-500">
                Planned stops: {formatInr(plannedCost)}
              </p>
            </div>
          </div>
        </form>

        {/* Daily Itinerary Builder + Place Picker */}
        <section className="grid gap-6 xl:grid-cols-12">
          {/* Left: Selected Day Plan */}
          <div className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Daily Itinerary
              </h2>
              <span className="text-xs font-medium text-stone-500">
                Select a day to edit stops
              </span>
            </div>

            {/* Day Selector Pills */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {draft.itinerary.map((day) => {
                const dateStr = addDaysToDateString(
                  draft.startDate,
                  day.dayNumber - 1
                );
                const isActive = activeDay?.dayNumber === day.dayNumber;
                return (
                  <button
                    key={day.dayNumber}
                    type="button"
                    onClick={() => setSelectedDay(day.dayNumber)}
                    className={`shrink-0 rounded-2xl border px-3.5 py-2 text-left transition ${
                      isActive
                        ? "border-teal-700 bg-teal-700 text-white shadow-sm"
                        : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    <p className="text-xs font-bold">Day {day.dayNumber}</p>
                    <p
                      className={`text-[11px] ${
                        isActive ? "text-teal-100" : "text-stone-500"
                      }`}
                    >
                      {formatLocalDate(dateStr, {
                        day: "numeric",
                        month: "short",
                      })}{" "}
                      · {day.activities.length} stops
                    </p>
                  </button>
                );
              })}
            </div>

            {activeDay && (
              <div className="space-y-4 pt-2">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="day-title"
                      className="block text-xs font-semibold text-stone-700"
                    >
                      Day {activeDay.dayNumber} Focus Title
                    </label>
                    <input
                      id="day-title"
                      type="text"
                      value={activeDay.title}
                      onChange={(e) =>
                        handleUpdateDayField("title", e.target.value)
                      }
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="day-notes"
                      className="block text-xs font-semibold text-stone-700"
                    >
                      Day Notes
                    </label>
                    <input
                      id="day-notes"
                      type="text"
                      value={activeDay.notes}
                      onChange={(e) =>
                        handleUpdateDayField("notes", e.target.value)
                      }
                      placeholder="Timing tips, dress code, transit reminders..."
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                </div>

                {/* Stops List */}
                <div className="space-y-3">
                  {activeDay.activities.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm text-stone-500">
                      No places planned for Day {activeDay.dayNumber} yet. Add a
                      place from the catalog or add a custom stop below.
                    </div>
                  ) : (
                    activeDay.activities.map((activity) => (
                      <div
                        key={activity.id}
                        className="rounded-2xl border border-stone-200 bg-stone-50/60 p-3.5"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="time"
                                aria-label={`Time for ${activity.title}`}
                                value={activity.timeSlot}
                                onChange={(e) =>
                                  handleUpdateActivity(activity.id, {
                                    timeSlot: e.target.value,
                                  })
                                }
                                className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-semibold text-stone-800"
                              />
                              <select
                                aria-label={`Category for ${activity.title}`}
                                value={activity.category}
                                onChange={(e) =>
                                  handleUpdateActivity(activity.id, {
                                    category: e.target.value as PlaceCategory,
                                  })
                                }
                                className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-700"
                              >
                                {Object.entries(CATEGORY_META).map(([key, meta]) => (
                                  <option key={key} value={key}>
                                    {meta.label}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                min={0}
                                aria-label={`Estimated cost for ${activity.title}`}
                                value={activity.estimatedCostInr}
                                onChange={(e) => {
                                  const next = Number.parseInt(e.target.value, 10);
                                  handleUpdateActivity(activity.id, {
                                    estimatedCostInr: Number.isNaN(next)
                                      ? 0
                                      : Math.max(0, next),
                                  });
                                }}
                                className="w-24 rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-700"
                              />
                              <span className="text-[11px] text-stone-500">INR</span>
                            </div>

                            <input
                              type="text"
                              aria-label="Stop title"
                              value={activity.title}
                              onChange={(e) =>
                                handleUpdateActivity(activity.id, {
                                  title: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-sm font-bold text-stone-900 focus:border-stone-300 focus:bg-white focus:outline-none"
                            />

                            <input
                              type="text"
                              aria-label={`Notes for ${activity.title}`}
                              value={activity.notes}
                              onChange={(e) =>
                                handleUpdateActivity(activity.id, {
                                  notes: e.target.value,
                                })
                              }
                              placeholder="Add notes..."
                              className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 outline-none focus:border-teal-600"
                            />
                          </div>

                          <div className="flex items-center gap-2 sm:flex-col sm:items-end">
                            <button
                              type="button"
                              onClick={() =>
                                void handleOpenDirections({
                                  placeName: activity.title,
                                  address: activity.address,
                                  coordinates: activity.coordinates,
                                })
                              }
                              className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                            >
                              <Navigation className="h-3.5 w-3.5 text-teal-700" />
                              Directions
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveActivity(activity.id)}
                              className="inline-flex min-h-9 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Add Custom Stop */}
                <form
                  onSubmit={handleAddCustomActivity}
                  className="rounded-2xl border border-stone-200 bg-stone-50 p-4"
                >
                  <p className="text-xs font-bold text-stone-800">
                    Add Custom Stop to Day {activeDay.dayNumber}
                  </p>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-4">
                    <input
                      type="text"
                      aria-label="Custom stop name"
                      value={customTitle}
                      onChange={(e) => {
                        setCustomTitle(e.target.value);
                        setCustomAddress(undefined);
                        setCustomCoords(undefined);
                      }}
                      placeholder="Place or activity name"
                      className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-teal-600 sm:col-span-2"
                    />
                    <select
                      aria-label="Custom stop category"
                      value={customCategory}
                      onChange={(e) =>
                        setCustomCategory(e.target.value as PlaceCategory)
                      }
                      className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-800"
                    >
                      {Object.entries(CATEGORY_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="time"
                      aria-label="Custom stop time"
                      value={customTime}
                      onChange={(e) => setCustomTime(e.target.value)}
                      className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-800"
                    />
                  </div>
                  <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="text"
                      aria-label="Custom stop notes"
                      value={customNotes}
                      onChange={(e) => setCustomNotes(e.target.value)}
                      placeholder="Optional notes"
                      className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-teal-600"
                    />
                    <input
                      type="number"
                      min={0}
                      aria-label="Custom stop estimated cost in INR"
                      value={customCost}
                      onChange={(e) => setCustomCost(e.target.value)}
                      placeholder="Est. INR"
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-teal-600 sm:w-28"
                    />
                    <OsmGeocodeButton
                      queryText={customTitle}
                      destinationHint={draft.destination}
                      onResolved={(resolved) => {
                        setCustomAddress(resolved.displayName);
                        setCustomCoords(resolved.coordinates);
                        setStatusMessage({
                          tone: "success",
                          text: `Matched "${resolved.displayName}" via OpenStreetMap. Click Add Stop to save it with coordinates.`,
                        });
                      }}
                      onError={(msg) =>
                        setStatusMessage({ tone: "warning", text: msg })
                      }
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-stone-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Stop
                    </button>
                  </div>
                  {customCoords && (
                    <p className="mt-2 text-[11px] text-teal-800">
                      Pinned via © OpenStreetMap contributors ({customCoords.lat.toFixed(4)},{" "}
                      {customCoords.lng.toFixed(4)}): {customAddress}
                    </p>
                  )}
                </form>
              </div>
            )}
          </div>

          {/* Right: Add Saved / Sample Places Without Duplicates */}
          <div className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-5">
            <div>
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Add Places to Day {activeDay?.dayNumber ?? 1}
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Includes attractions, food, hotels, temples, transport, and shopping.
                Duplicate entries on the same day are blocked.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={categoryFilter === "all"}
                onClick={() => setCategoryFilter("all")}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  categoryFilter === "all"
                    ? "bg-stone-900 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                All
              </button>
              {Object.entries(CATEGORY_META).map(([key, meta]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={categoryFilter === key}
                  onClick={() => setCategoryFilter(key as PlaceCategory)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    categoryFilter === key
                      ? "bg-teal-700 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {meta.label}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={showSavedOnly}
                onClick={() => setShowSavedOnly((prev) => !prev)}
                className={`ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                  showSavedOnly
                    ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                    : "bg-stone-100 text-stone-700"
                }`}
              >
                <Bookmark className="h-3 w-3" />
                Saved Only
              </button>
            </div>

            <div className="max-h-[34rem] space-y-3 overflow-y-auto pr-1">
              {filteredPlaces.map((place) => {
                const alreadyInDay = activeDay
                  ? isPlaceInDay(activeDay, place)
                  : false;
                const isSaved = savedPlaceIds.includes(place.id);
                const meta = CATEGORY_META[place.category];

                return (
                  <div
                    key={place.id}
                    className="rounded-2xl border border-stone-200 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-[11px] font-medium text-stone-500">
                            {place.destination}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-bold text-stone-900">
                          {place.name}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleSavePlace(place.id)}
                        aria-label={isSaved ? "Unsave place" : "Save place"}
                        className={`rounded-full p-1.5 ${
                          isSaved
                            ? "bg-teal-50 text-teal-700"
                            : "bg-stone-100 text-stone-500 hover:text-stone-800"
                        }`}
                      >
                        <Bookmark
                          className={`h-4 w-4 ${isSaved ? "fill-teal-700" : ""}`}
                        />
                      </button>
                    </div>

                    <p className="mt-1 text-xs text-stone-600">
                      {place.description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                      <span>
                        Best: {place.bestSeason} · Est.{" "}
                        {place.estimatedCostInr === 0
                          ? "Free"
                          : formatInr(place.estimatedCostInr)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleOpenDirections({
                              placeName: place.name,
                              address: place.address,
                              coordinates: place.coordinates,
                            })
                          }
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-semibold text-stone-700 hover:bg-stone-50"
                        >
                          <Navigation className="h-3 w-3 text-teal-700" />
                          Map
                        </button>
                        <button
                          type="button"
                          disabled={alreadyInDay}
                          onClick={() => handleAddPlaceToDay(place)}
                          className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                            alreadyInDay
                              ? "cursor-not-allowed bg-stone-100 text-stone-600 ring-1 ring-stone-200"
                              : "bg-teal-700 text-white hover:bg-teal-800"
                          }`}
                        >
                          {alreadyInDay
                            ? `In Day ${activeDay?.dayNumber ?? 1}`
                            : `+ Day ${activeDay?.dayNumber ?? 1}`}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredPlaces.length === 0 && (
                <p className="py-8 text-center text-xs text-stone-500">
                  No sample places match this filter yet.
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
