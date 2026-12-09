"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ExternalLink,
  Info,
  Pencil,
  Plus,
  Ticket,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StorageScopeBadge } from "@/components/StorageScopeBadge";
import { useYatraMate } from "@/components/YatraMateProvider";
import {
  formatInr,
  formatLocalDate,
  getTodayDateString,
} from "@/lib/date";
import type { BookingRecordType, UserBookingRecord } from "@/types/travel";

const RECORD_TYPE_LABELS: Record<BookingRecordType, string> = {
  train: "Train",
  bus: "Bus",
  flight: "Flight",
  stay: "Stay",
  other: "Other",
};

const OFFICIAL_PORTALS = [
  {
    name: "IRCTC Official Rail Portal",
    href: "https://www.irctc.co.in/",
    description:
      "Official Indian Railways portal for checking live trains, availability, and booking rail tickets.",
  },
  {
    name: "Incredible India (Ministry of Tourism)",
    href: "https://www.incredibleindia.gov.in/",
    description:
      "Official Government of India travel portal for destination connections and transport guidance.",
  },
];

export function TicketsView() {
  const {
    trips,
    bookingRecords: records,
    extraStorageScope,
    extraCloudTablesNotice,
    pendingExtraImports,
    syncMode,
    saveBookingRecord,
    removeBookingRecord,
  } = useYatraMate();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [recordType, setRecordType] = useState<BookingRecordType>("train");
  const [title, setTitle] = useState("");
  const [providerName, setProviderName] = useState("");
  const [referenceCode, setReferenceCode] = useState("");
  const [fromCity, setFromCity] = useState("");
  const [toCity, setToCity] = useState("");
  const [eventDate, setEventDate] = useState(() => getTodayDateString());
  const [travelers, setTravelers] = useState(1);
  const [amountInr, setAmountInr] = useState("0");
  const [tripId, setTripId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "success" | "warning" | "info";
    text: string;
  } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setRecordType("train");
    setTitle("");
    setProviderName("");
    setReferenceCode("");
    setFromCity("");
    setToCity("");
    setEventDate(getTodayDateString());
    setTravelers(1);
    setAmountInr("0");
    setTripId("");
    setNotes("");
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setStatusMessage({
        tone: "warning",
        text: "Enter a booking title or route name (for example, Shatabdi Express or Hotel Check-in).",
      });
      return;
    }

    const parsedAmount = Number.parseFloat(amountInr);
    setSaving(true);
    const res = await saveBookingRecord({
      id: editingId ?? undefined,
      recordType,
      title: cleanTitle,
      providerName,
      referenceCode,
      fromCity,
      toCity,
      eventDate: eventDate || getTodayDateString(),
      travelers: Math.max(1, travelers),
      amountInr: Number.isNaN(parsedAmount) ? 0 : Math.max(0, parsedAmount),
      tripId: tripId || undefined,
      notes,
    });
    setSaving(false);

    setStatusMessage({
      tone: res.ok ? "success" : "warning",
      text: res.message,
    });

    if (res.ok) {
      resetForm();
    }
  };

  const handleStartEdit = (rec: UserBookingRecord) => {
    setEditingId(rec.id);
    setRecordType(rec.recordType);
    setTitle(rec.title);
    setProviderName(rec.providerName);
    setReferenceCode(rec.referenceCode);
    setFromCity(rec.fromCity);
    setToCity(rec.toCity);
    setEventDate(rec.eventDate);
    setTravelers(rec.travelers);
    setAmountInr(String(rec.amountInr));
    setTripId(rec.tripId ?? "");
    setNotes(rec.notes);
    setStatusMessage({
      tone: "info",
      text: `Editing "${rec.title}". Save your updates below.`,
    });
  };

  const handleDeleteRecord = async (id: string) => {
    const res = await removeBookingRecord(id);
    if (editingId === id) {
      resetForm();
    }
    setStatusMessage({
      tone: res.ok ? "info" : "warning",
      text: res.message,
    });
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                Travel Bookings &amp; Transit Notes
              </h1>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Save your own PNRs, ticket references, and transit notes, and
                use official portals below for actual ticket bookings.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StorageScopeBadge scope={extraStorageScope} />
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
                <Ticket className="h-3.5 w-3.5 text-teal-700" />
                Booking Notes
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
            <p>
              YatraMate does not sell bus, train, or flight tickets, access live
              seat inventory, or process payments. Booking references and PNRs
              are treated as sensitive personal notes and never upload from this
              browser automatically without your explicit import confirmation.
            </p>
          </div>

          {syncMode === "cloud" && extraCloudTablesNotice && (
            <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              {extraCloudTablesNotice}
            </p>
          )}

          {syncMode === "cloud" &&
            extraStorageScope === "cloud" &&
            pendingExtraImports.bookings.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
                <span>
                  {pendingExtraImports.bookings.length} local booking{" "}
                  {pendingExtraImports.bookings.length === 1
                    ? "note is"
                    : "notes are"}{" "}
                  stored only in this browser and will not upload automatically.
                </span>
                <Link
                  href="/profile"
                  className="font-bold text-teal-800 underline hover:text-teal-900"
                >
                  Review &amp; Import in Profile
                </Link>
              </div>
            )}
        </section>

        {statusMessage && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              statusMessage.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : statusMessage.tone === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-sky-200 bg-sky-50 text-sky-900"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Official Booking Portals */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-stone-900">
            Official Booking &amp; Travel Portals
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Links open external official websites in a new tab so you can check
            live schedules and complete bookings directly.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {OFFICIAL_PORTALS.map((portal) => (
              <a
                key={portal.href}
                href={portal.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 transition hover:border-teal-300 hover:bg-teal-50/30"
              >
                <div>
                  <p className="text-sm font-bold text-stone-900">
                    {portal.name}
                  </p>
                  <p className="mt-1 text-xs text-stone-600">
                    {portal.description}
                  </p>
                </div>
                <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              </a>
            ))}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Add/Edit booking note */}
          <section className="lg:col-span-5">
            <form
              onSubmit={(e) => void handleSaveRecord(e)}
              className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-base font-bold text-stone-900">
                {editingId
                  ? "Edit Booking or Transit Note"
                  : "Add Booking or Transit Note"}
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                {extraStorageScope === "cloud"
                  ? "Saves privately to your signed-in account."
                  : "Saves locally in this browser only."}
              </p>

              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      Type
                    </span>
                    <select
                      value={recordType}
                      onChange={(e) =>
                        setRecordType(e.target.value as BookingRecordType)
                      }
                      className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                    >
                      {Object.entries(RECORD_TYPE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      Travel Date
                    </span>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-xs font-semibold text-stone-700">
                    Booking Title or Service
                  </span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., 12015 Ajmer Shatabdi or Overnight Volvo"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      Provider / Operator
                    </span>
                    <input
                      type="text"
                      value={providerName}
                      onChange={(e) => setProviderName(e.target.value)}
                      placeholder="e.g., IRCTC, RSRTC"
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      PNR / Reference Code
                    </span>
                    <input
                      type="text"
                      value={referenceCode}
                      onChange={(e) => setReferenceCode(e.target.value)}
                      placeholder="Sensitive — private note"
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      From
                    </span>
                    <input
                      type="text"
                      value={fromCity}
                      onChange={(e) => setFromCity(e.target.value)}
                      placeholder="Origin city"
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      To
                    </span>
                    <input
                      type="text"
                      value={toCity}
                      onChange={(e) => setToCity(e.target.value)}
                      placeholder="Destination city"
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      Travelers
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={travelers}
                      onChange={(e) =>
                        setTravelers(Math.max(1, Number(e.target.value) || 1))
                      }
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      Amount Paid (INR)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={amountInr}
                      onChange={(e) => setAmountInr(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                    />
                  </label>
                </div>

                {trips.length > 0 && (
                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      Link to Trip (Optional)
                    </span>
                    <select
                      value={tripId}
                      onChange={(e) => setTripId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                    >
                      <option value="">No specific trip</option>
                      {trips.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.destination} ({t.startDate})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="block">
                  <span className="text-xs font-semibold text-stone-700">
                    Notes (Coach, Seat, Platform, Pickup)
                  </span>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional boarding time, terminal, or luggage notes"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                  />
                </label>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    {saving
                      ? "Saving..."
                      : editingId
                      ? "Save Booking Changes"
                      : extraStorageScope === "cloud"
                      ? "Save Booking Note to Cloud"
                      : "Save Booking Note Locally"}
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="inline-flex min-h-10 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </form>
          </section>

          {/* Saved booking records */}
          <section className="lg:col-span-7">
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-stone-900">
                  Saved Booking &amp; Transit Notes ({records.length})
                </h2>
                <StorageScopeBadge scope={extraStorageScope} />
              </div>

              {records.length === 0 ? (
                <p className="mt-3 text-sm text-stone-500">
                  No booking or transit notes saved yet. Add a reference on the
                  left after booking with your chosen carrier.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {records.map((rec) => {
                    const linkedTrip = rec.tripId
                      ? trips.find((t) => t.id === rec.tripId)
                      : null;
                    return (
                      <li
                        key={rec.id}
                        className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
                                {RECORD_TYPE_LABELS[rec.recordType]}
                              </span>
                              <span className="rounded-full bg-stone-200/70 px-2.5 py-0.5 text-[11px] font-medium text-stone-700">
                                Personal Record ({extraStorageScope === "cloud" ? "Cloud" : "Local"})
                              </span>
                              {linkedTrip && (
                                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-700 ring-1 ring-stone-200">
                                  {linkedTrip.destination}
                                </span>
                              )}
                            </div>
                            <h3 className="mt-2 text-sm font-bold text-stone-900">
                              {rec.title}
                            </h3>
                            <p className="mt-0.5 text-xs text-stone-600">
                              {rec.fromCity && rec.toCity
                                ? `${rec.fromCity} → ${rec.toCity} · `
                                : ""}
                              {formatLocalDate(rec.eventDate)} ·{" "}
                              {rec.travelers}{" "}
                              {rec.travelers === 1 ? "traveler" : "travelers"}
                              {rec.amountInr > 0
                                ? ` · ${formatInr(rec.amountInr)}`
                                : ""}
                            </p>
                            {(rec.providerName || rec.referenceCode) && (
                              <p className="mt-1 text-xs font-medium text-stone-700">
                                {rec.providerName ? `${rec.providerName}` : ""}
                                {rec.providerName && rec.referenceCode
                                  ? " · "
                                  : ""}
                                {rec.referenceCode
                                  ? `Ref / PNR: ${rec.referenceCode}`
                                  : ""}
                              </p>
                            )}
                            {rec.notes && (
                              <p className="mt-1.5 text-xs text-stone-500">
                                {rec.notes}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(rec)}
                              aria-label={`Edit booking note ${rec.title}`}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteRecord(rec.id)}
                              aria-label={`Remove booking note ${rec.title}`}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
