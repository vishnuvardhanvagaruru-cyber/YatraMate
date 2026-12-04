"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CloudSun, Info, Sparkles, ThermometerSun, Umbrella } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { DEMO_SEASONAL_WEATHER } from "@/data/mockData";
import { formatLocalDate } from "@/lib/date";

export function WeatherView() {
  const { trips } = useYatraMate();
  const [selectedDestination, setSelectedDestination] = useState<string>("all");

  const tripDestinations = useMemo(
    () => Array.from(new Set(trips.map((t) => t.destination))),
    [trips]
  );

  const visibleSamples = useMemo(() => {
    if (selectedDestination === "all") return DEMO_SEASONAL_WEATHER;
    const lower = selectedDestination.toLowerCase();
    return DEMO_SEASONAL_WEATHER.filter((item) =>
      item.destination.toLowerCase().includes(lower.split(",")[0].trim())
    );
  }, [selectedDestination]);

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  Weather &amp; Seasonal Guide
                </h1>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-950">
                  Demo Seasonal Data — Not Live Forecast
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Typical seasonal conditions and packing pointers to help plan your
                dates. Always check an official live weather service before
                departing.
              </p>
            </div>

            <Link
              href="/planner"
              className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Adjust Trip Dates
            </Link>
          </div>

          <div
            role="note"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
            <span>
              <strong>Sample Reference Only:</strong> Temperature ranges and
              rainfall notes below are illustrative seasonal demo data, not live
              real-time meteorological readings.
            </span>
          </div>

          {/* Filter by User Trips */}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={selectedDestination === "all"}
              onClick={() => setSelectedDestination("all")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedDestination === "all"
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              All Sample Destinations
            </button>
            {tripDestinations.map((dest) => (
              <button
                key={dest}
                type="button"
                aria-pressed={selectedDestination === dest}
                onClick={() => setSelectedDestination(dest)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedDestination === dest
                    ? "bg-teal-700 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {dest}
              </button>
            ))}
          </div>
        </section>

        {/* Your Planned Trip Dates Reminder */}
        {trips.length > 0 && (
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip) => (
              <div
                key={trip.id}
                className="rounded-2xl border border-stone-200 bg-white p-4 text-xs shadow-sm"
              >
                <p className="font-bold text-stone-900">{trip.destination}</p>
                <p className="mt-0.5 text-stone-600">
                  Planned start: {formatLocalDate(trip.startDate)} ({trip.days}d)
                </p>
              </div>
            ))}
          </section>
        )}

        {visibleSamples.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <CloudSun className="mx-auto h-7 w-7 text-stone-400" />
            <p className="mt-2 text-sm font-bold text-stone-900">
              No sample seasonal guide for &ldquo;{selectedDestination}&rdquo;
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Check your national meteorological agency or local forecast closer
              to your travel dates.
            </p>
          </section>
        ) : (
          <section className="grid gap-4 md:grid-cols-2">
            {visibleSamples.map((item) => (
              <article
                key={item.destination}
                className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                      {item.destination}
                    </h2>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-teal-800">
                      <Sparkles className="h-3.5 w-3.5" />
                      Best Season: {item.bestSeason}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-900 ring-1 ring-amber-200">
                    Demo Sample
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-stone-600">
                  {item.summary}
                </p>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-2xl bg-stone-50 p-3 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-stone-700">
                      <ThermometerSun className="h-3.5 w-3.5 text-amber-700" />
                      Sample Temp Range
                    </p>
                    <p className="mt-1 font-bold text-stone-900">
                      {item.avgTempRangeC}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-stone-50 p-3 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-stone-700">
                      <Umbrella className="h-3.5 w-3.5 text-sky-700" />
                      Rain Pattern
                    </p>
                    <p className="mt-1 font-semibold text-stone-900">
                      {item.rainOutlook}
                    </p>
                  </div>
                </div>

                <div className="mt-4 border-t border-stone-100 pt-3">
                  <p className="text-xs font-bold text-stone-800">Packing Tips</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-stone-600">
                    {item.packingTips.map((tip) => (
                      <li key={tip} className="flex gap-2">
                        <span className="text-teal-700" aria-hidden="true">
                          •
                        </span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </AppShell>
  );
}
