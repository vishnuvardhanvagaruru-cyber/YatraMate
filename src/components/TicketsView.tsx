"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Bus,
  CheckCircle2,
  Info,
  Plane,
  Search,
  Ticket,
  TrainFront,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { DEMO_TRANSPORT_OPTIONS } from "@/data/mockData";
import { formatInr, formatLocalDate, getTodayDateString } from "@/lib/date";
import {
  getServerTicketsSnapshot,
  loadDemoTicketReservations,
  persistDemoTicketReservations,
  subscribeToStorage,
} from "@/lib/storage";
import type {
  DemoTicketReservation,
  DemoTransportOption,
  TransportMode,
} from "@/types/travel";

const MODE_LABELS: Record<TransportMode, string> = {
  bus: "Bus",
  train: "Train",
  flight: "Flight",
};

function ModeIcon({ mode }: { mode: TransportMode }) {
  if (mode === "train") return <TrainFront className="h-4 w-4 text-teal-700" />;
  if (mode === "flight") return <Plane className="h-4 w-4 text-teal-700" />;
  return <Bus className="h-4 w-4 text-teal-700" />;
}

export function TicketsView() {
  const { trips } = useYatraMate();
  const reservations = useSyncExternalStore(
    subscribeToStorage,
    loadDemoTicketReservations,
    getServerTicketsSnapshot
  );

  const [modeFilter, setModeFilter] = useState<TransportMode | "all">("all");
  const [routeQuery, setRouteQuery] = useState("");
  const [selectedOptionId, setSelectedOptionId] = useState(
    DEMO_TRANSPORT_OPTIONS[0].id
  );
  const [travelDate, setTravelDate] = useState(() => getTodayDateString());
  const [passengers, setPassengers] = useState("2");
  const [passengerLabel, setPassengerLabel] = useState("");
  const [selectedTripId, setSelectedTripId] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredOptions = useMemo(() => {
    const q = routeQuery.trim().toLowerCase();
    return DEMO_TRANSPORT_OPTIONS.filter((opt) => {
      if (modeFilter !== "all" && opt.mode !== modeFilter) return false;
      if (
        q &&
        !`${opt.fromCity} ${opt.toCity} ${opt.operator} ${opt.routeCode}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [modeFilter, routeQuery]);

  const selectedOption: DemoTransportOption = useMemo(() => {
    return (
      DEMO_TRANSPORT_OPTIONS.find((o) => o.id === selectedOptionId) ??
      DEMO_TRANSPORT_OPTIONS[0]
    );
  }, [selectedOptionId]);

  const parsedPassengers = Math.max(
    1,
    Math.min(10, Number.parseInt(passengers, 10) || 1)
  );
  const estimatedTotal = selectedOption.sampleFareInr * parsedPassengers;

  const handleSimulateBooking = (e: React.FormEvent) => {
    e.preventDefault();
    const label = passengerLabel.trim() || "Demo Traveler";

    const nextReservation: DemoTicketReservation = {
      id: `tkt-${Date.now()}`,
      transportId: selectedOption.id,
      mode: selectedOption.mode,
      operator: selectedOption.operator,
      routeCode: selectedOption.routeCode,
      fromCity: selectedOption.fromCity,
      toCity: selectedOption.toCity,
      travelDate,
      passengers: parsedPassengers,
      passengerLabel: label,
      tripId: selectedTripId || undefined,
      sampleTotalInr: estimatedTotal,
      createdAt: new Date().toISOString(),
      isDemo: true,
    };

    persistDemoTicketReservations([nextReservation, ...reservations]);
    setPassengerLabel("");
    setFeedback(
      `Demo reservation simulated locally for ${selectedOption.fromCity} → ${selectedOption.toCity} (${selectedOption.routeCode}). No real ticket was booked and no payment was collected.`
    );
  };

  const handleDeleteReservation = (id: string) => {
    persistDemoTicketReservations(reservations.filter((r) => r.id !== id));
    setFeedback("Removed local simulated reservation.");
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  Bus, Train &amp; Flight Planner (Demo)
                </h1>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-950">
                  Demo Simulation Only
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Search sample routes and test a simulated reservation flow. No
                live schedules, payments, or real ticket bookings are processed.
              </p>
            </div>

            <Link
              href="/journeys"
              className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              View in My Journeys
            </Link>
          </div>

          <div
            role="note"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
            <span>
              <strong>Demo Data Only:</strong> Departure times, route codes,
              availability tags, and fares are sample estimates. Do not enter
              real payment details; no actual tickets are issued.
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <label htmlFor="tickets-search" className="sr-only">
                Search city or route
              </label>
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
              <input
                id="tickets-search"
                type="search"
                value={routeQuery}
                onChange={(e) => setRouteQuery(e.target.value)}
                placeholder="Search origin, destination, or route code..."
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:col-span-6">
              {(["all", "bus", "train", "flight"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={modeFilter === mode}
                  onClick={() => setModeFilter(mode)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    modeFilter === mode
                      ? "bg-teal-700 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {mode === "all" ? "All Modes" : MODE_LABELS[mode]}
                </button>
              ))}
            </div>
          </div>
        </section>

        {feedback && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-950 sm:text-sm"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{feedback}</span>
          </div>
        )}

        <section className="grid gap-6 lg:grid-cols-12">
          {/* Demo Transport Search Results */}
          <div className="space-y-3 lg:col-span-7">
            {filteredOptions.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm font-semibold text-stone-700">
                No sample routes match your search.
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = selectedOption.id === opt.id;
                return (
                  <article
                    key={opt.id}
                    className={`rounded-3xl border bg-white p-5 shadow-sm transition ${
                      isSelected
                        ? "border-teal-600 ring-1 ring-teal-200"
                        : "border-stone-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-800">
                            <ModeIcon mode={opt.mode} />
                            {MODE_LABELS[opt.mode]}
                          </span>
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-950">
                            Demo Schedule
                          </span>
                          <span className="font-mono text-[11px] text-stone-500">
                            {opt.routeCode}
                          </span>
                        </div>
                        <h2 className="mt-2 text-base font-bold text-stone-900">
                          {opt.fromCity} → {opt.toCity}
                        </h2>
                        <p className="text-xs text-stone-500">{opt.operator}</p>
                      </div>

                      <div className="text-right">
                        <p className="text-base font-bold text-stone-900">
                          {formatInr(opt.sampleFareInr)}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          Sample fare / person
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3 text-xs">
                      <span className="text-stone-700">
                        Dep <strong>{opt.departureTime}</strong> → Arr{" "}
                        <strong>{opt.arrivalTime}</strong> ({opt.durationLabel}) ·{" "}
                        <span className="text-stone-500">
                          {opt.sampleAvailabilityLabel}
                        </span>
                      </span>

                      <button
                        type="button"
                        onClick={() => setSelectedOptionId(opt.id)}
                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                          isSelected
                            ? "bg-stone-900 text-white"
                            : "bg-teal-700 text-white hover:bg-teal-800"
                        }`}
                      >
                        <Ticket className="h-3.5 w-3.5" />
                        {isSelected ? "Selected" : "Simulate Reservation"}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Simulated Reservation Form & Local History */}
          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={handleSimulateBooking}
              className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Simulated Ticket Flow (No Payment)
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  {selectedOption.fromCity} → {selectedOption.toCity} (
                  {selectedOption.routeCode})
                </p>
              </div>

              <div>
                <label
                  htmlFor="ticket-trip-link"
                  className="block text-xs font-semibold text-stone-700"
                >
                  Link to Trip (Optional)
                </label>
                <select
                  id="ticket-trip-link"
                  value={selectedTripId}
                  onChange={(e) => setSelectedTripId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-medium text-stone-800"
                >
                  <option value="">No specific trip</option>
                  {trips.map((trip) => (
                    <option key={trip.id} value={trip.id}>
                      {trip.destination} ({formatLocalDate(trip.startDate)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="ticket-date"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    Travel Date
                  </label>
                  <input
                    id="ticket-date"
                    type="date"
                    required
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ticket-passengers"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    Passengers (1–10)
                  </label>
                  <input
                    id="ticket-passengers"
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={passengers}
                    onChange={(e) => setPassengers(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="ticket-passenger-label"
                  className="block text-xs font-semibold text-stone-700"
                >
                  Traveler Label (Optional)
                </label>
                <input
                  id="ticket-passenger-label"
                  type="text"
                  maxLength={60}
                  value={passengerLabel}
                  onChange={(e) => setPassengerLabel(e.target.value)}
                  placeholder="e.g., Family Group (2 seats)"
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900"
                />
              </div>

              <div className="rounded-2xl bg-stone-50 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-stone-600">Sample Estimated Total</span>
                  <span className="text-sm font-bold text-stone-900">
                    {formatInr(estimatedTotal)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                <Ticket className="h-3.5 w-3.5" />
                Save Simulated Reservation
              </button>
              <p className="text-[11px] text-stone-500">
                No real ticket is booked and no payment details are collected.
              </p>
            </form>

            {/* Saved Simulated Reservations */}
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-stone-900">
                Simulated Reservations ({reservations.length})
              </h2>
              {reservations.length === 0 ? (
                <p className="mt-2 text-xs text-stone-500">
                  No simulated ticket reservations saved yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {reservations.map((res) => (
                    <li
                      key={res.id}
                      className="flex items-start justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50/70 p-3 text-xs"
                    >
                      <div>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                          Demo · Not a Real Ticket
                        </span>
                        <p className="mt-1 font-bold text-stone-900">
                          {res.fromCity} → {res.toCity} ({MODE_LABELS[res.mode]})
                        </p>
                        <p className="text-[11px] text-stone-600">
                          {formatLocalDate(res.travelDate)} · {res.passengers}{" "}
                          {res.passengers === 1 ? "passenger" : "passengers"} ·{" "}
                          {formatInr(res.sampleTotalInr)}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {res.passengerLabel} · {res.routeCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove simulated reservation ${res.routeCode}`}
                        onClick={() => handleDeleteReservation(res.id)}
                        className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
