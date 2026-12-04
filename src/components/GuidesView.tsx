"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  CheckCircle2,
  Info,
  Languages,
  Send,
  Trash2,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { DEMO_GUIDES } from "@/data/mockData";
import { formatInr, formatLocalDate, getTodayDateString } from "@/lib/date";
import {
  getServerGuideRequestsSnapshot,
  loadDemoGuideRequests,
  persistDemoGuideRequests,
  subscribeToStorage,
} from "@/lib/storage";
import type { DemoGuideProfile, DemoGuideRequest } from "@/types/travel";

export function GuidesView() {
  const { trips } = useYatraMate();
  const requests = useSyncExternalStore(
    subscribeToStorage,
    loadDemoGuideRequests,
    getServerGuideRequestsSnapshot
  );

  const [destinationFilter, setDestinationFilter] = useState("all");
  const [selectedGuideId, setSelectedGuideId] = useState(DEMO_GUIDES[0].id);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [preferredDate, setPreferredDate] = useState(() => getTodayDateString());
  const [travelers, setTravelers] = useState("2");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const destinations = useMemo(
    () => Array.from(new Set(DEMO_GUIDES.map((g) => g.destination))),
    []
  );

  const filteredGuides = useMemo(() => {
    if (destinationFilter === "all") return DEMO_GUIDES;
    return DEMO_GUIDES.filter((g) => g.destination === destinationFilter);
  }, [destinationFilter]);

  const selectedGuide: DemoGuideProfile = useMemo(() => {
    return (
      DEMO_GUIDES.find((g) => g.id === selectedGuideId) ?? DEMO_GUIDES[0]
    );
  }, [selectedGuideId]);

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTravelers = Number.parseInt(travelers, 10);
    const safeTravelers =
      Number.isFinite(parsedTravelers) && parsedTravelers >= 1
        ? Math.min(20, parsedTravelers)
        : 2;

    const newReq: DemoGuideRequest = {
      id: `greq-${Date.now()}`,
      guideId: selectedGuide.id,
      guideName: selectedGuide.name,
      destination: selectedGuide.destination,
      tripId: selectedTripId || undefined,
      preferredDate,
      travelers: safeTravelers,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
      isDemo: true,
    };

    persistDemoGuideRequests([newReq, ...requests]);
    setNotes("");
    setFeedback(
      `Demo request saved locally for ${selectedGuide.name}. No real guide request or booking was sent.`
    );
  };

  const handleDeleteRequest = (id: string) => {
    persistDemoGuideRequests(requests.filter((r) => r.id !== id));
    setFeedback("Removed local demo guide request.");
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  Local Guides (Demo)
                </h1>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-950">
                  Demo &amp; Unverified Profiles
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Explore sample guide profiles and test a simulated request form.
                Listings are unverified demo entries — no real requests, messages,
                or bookings are sent.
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
              <strong>Demo Notice:</strong> All guide names, languages, and sample
              rates are unverified placeholders. YatraMate does not verify guides,
              collect payments, or send real booking requests.
            </span>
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
          {/* Sample Guide Listings */}
          <div className="space-y-4 lg:col-span-7">
            {filteredGuides.map((guide) => {
              const isSelected = selectedGuide.id === guide.id;
              return (
                <article
                  key={guide.id}
                  className={`rounded-3xl border bg-white p-5 shadow-sm transition ${
                    isSelected
                      ? "border-teal-600 ring-1 ring-teal-200"
                      : "border-stone-200"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-950">
                          Demo · Unverified
                        </span>
                        <span className="text-xs font-medium text-stone-500">
                          {guide.destination}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-stone-900 sm:text-lg">
                        {guide.name}
                      </h2>
                    </div>

                    <span className="rounded-xl bg-stone-100 px-3 py-1 text-xs font-bold text-stone-800">
                      Sample {formatInr(guide.sampleHalfDayRateInr)} / half-day
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-stone-600">
                    {guide.bio}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-stone-700">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-stone-50 px-2.5 py-1 font-medium">
                      <Languages className="h-3.5 w-3.5 text-teal-700" />
                      {guide.languages.join(", ")}
                    </span>
                    {guide.specialties.map((spec) => (
                      <span
                        key={spec}
                        className="rounded-lg bg-teal-50 px-2.5 py-1 font-medium text-teal-800"
                      >
                        {spec}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 border-t border-stone-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setSelectedGuideId(guide.id)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                        isSelected
                          ? "bg-stone-900 text-white"
                          : "bg-teal-700 text-white hover:bg-teal-800"
                      }`}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {isSelected ? "Selected in Form" : "Select for Demo Request"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Demo Request Form + Saved Local Requests */}
          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={handleSubmitRequest}
              className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Simulate Guide Request (Demo)
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Selected: <strong>{selectedGuide.name}</strong> (
                  {selectedGuide.destination})
                </p>
              </div>

              <div>
                <label
                  htmlFor="guide-trip-link"
                  className="block text-xs font-semibold text-stone-700"
                >
                  Link to Trip (Optional)
                </label>
                <select
                  id="guide-trip-link"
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
                    htmlFor="guide-date"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    Preferred Date
                  </label>
                  <input
                    id="guide-date"
                    type="date"
                    required
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="guide-travelers"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    Travelers
                  </label>
                  <input
                    id="guide-travelers"
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={travelers}
                    onChange={(e) => setTravelers(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="guide-notes"
                  className="block text-xs font-semibold text-stone-700"
                >
                  Walk Interests / Notes
                </label>
                <textarea
                  id="guide-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Morning heritage walk, preferred language..."
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900"
                />
              </div>

              <button
                type="submit"
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                <Send className="h-3.5 w-3.5" />
                Save Demo Request Locally
              </button>
              <p className="text-[11px] text-stone-500">
                No payment is taken and no external request or booking is sent.
              </p>
            </form>

            {/* Recent Local Demo Requests */}
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-stone-900">
                Saved Demo Guide Requests ({requests.length})
              </h2>
              {requests.length === 0 ? (
                <p className="mt-2 text-xs text-stone-500">
                  No demo guide requests saved yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {requests.map((req) => (
                    <li
                      key={req.id}
                      className="flex items-start justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50/70 p-3 text-xs"
                    >
                      <div>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                          Demo Simulation
                        </span>
                        <p className="mt-1 font-bold text-stone-900">
                          {req.guideName}
                        </p>
                        <p className="text-[11px] text-stone-600">
                          {req.destination} · {formatLocalDate(req.preferredDate)} ·{" "}
                          {req.travelers} travelers
                        </p>
                        {req.notes && (
                          <p className="mt-1 text-[11px] text-stone-500">
                            {req.notes}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove demo request for ${req.guideName}`}
                        onClick={() => handleDeleteRequest(req.id)}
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
