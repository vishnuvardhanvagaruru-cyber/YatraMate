"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CloudSun,
  Droplets,
  ExternalLink,
  Info,
  KeyRound,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  ThermometerSun,
  Umbrella,
  Wind,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { formatLocalDate } from "@/lib/date";
import {
  buildWeatherApiPackingAdvice,
  GENERAL_PACKING_ITEMS,
} from "@/lib/packing";
import type { LiveWeatherReport, WeatherErrorReason } from "@/lib/weatherServer";

export function WeatherView() {
  const { trips } = useYatraMate();

  const tripDestinations = useMemo(
    () => Array.from(new Set(trips.map((t) => t.destination).filter(Boolean))),
    [trips]
  );

  const [selectedQueryOverride, setSelectedQueryOverride] = useState<
    string | null
  >(null);
  const activeQuery = (
    selectedQueryOverride ??
    tripDestinations[0] ??
    ""
  ).trim();

  const [customCityInput, setCustomCityInput] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [weatherOutcome, setWeatherOutcome] = useState<{
    queryKey: string;
    ok: boolean;
    report?: LiveWeatherReport;
    reason?: WeatherErrorReason;
    message?: string;
  } | null>(null);

  const requestKey = `${activeQuery}::${refreshTick}`;

  useEffect(() => {
    if (activeQuery.length < 2) {
      return;
    }

    let cancelled = false;

    const loadForecast = async () => {
      try {
        const params = new URLSearchParams({ q: activeQuery });
        const res = await fetch(`/api/weather?${params.toString()}`);
        const data = (await res.json()) as
          | {
              ok: true;
              report: LiveWeatherReport;
            }
          | {
              ok: false;
              reason?: WeatherErrorReason;
              message?: string;
            };

        if (cancelled) return;

        if (!res.ok || !data.ok) {
          setWeatherOutcome({
            queryKey: requestKey,
            ok: false,
            reason: (!data.ok && data.reason) || "provider_error",
            message:
              (!data.ok && data.message) ||
              "Could not retrieve a live 3-day forecast from WeatherAPI.",
          });
          return;
        }

        setWeatherOutcome({
          queryKey: requestKey,
          ok: true,
          report: data.report,
        });
      } catch {
        if (!cancelled) {
          setWeatherOutcome({
            queryKey: requestKey,
            ok: false,
            reason: "provider_error",
            message:
              "Could not reach the /api/weather endpoint. Check your connection and retry.",
          });
        }
      }
    };

    void loadForecast();

    return () => {
      cancelled = true;
    };
  }, [activeQuery, requestKey]);

  const isLoading =
    activeQuery.length >= 2 && weatherOutcome?.queryKey !== requestKey;
  const activeResult =
    weatherOutcome?.queryKey === requestKey ? weatherOutcome : null;

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customCityInput.trim();
    if (cleaned.length >= 2) {
      setSelectedQueryOverride(cleaned);
      setRefreshTick((t) => t + 1);
    }
  };

  const matchingTrip = useMemo(() => {
    if (!activeQuery) return trips[0] ?? null;
    const normalized = activeQuery.toLowerCase();
    const head = normalized.split(",")[0].trim();
    return (
      trips.find((t) => t.destination.toLowerCase() === normalized) ??
      trips.find((t) =>
        t.destination.toLowerCase().includes(head)
      ) ??
      null
    );
  }, [activeQuery, trips]);

  const weatherPackingAdvice = useMemo(() => {
    if (!activeResult?.ok || !activeResult.report) return null;
    return buildWeatherApiPackingAdvice(activeResult.report, matchingTrip);
  }, [activeResult, matchingTrip]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Live Weather Header & Destination Selector */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  Weather Forecast &amp; Travel Guide
                </h1>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
                  Live 3-Day Forecast (WeatherAPI)
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                View live current conditions and a 3-day outlook from
                WeatherAPI, plus weather-based packing guidance when your trip
                falls inside the 3-day forecast window.
              </p>
              <a
                href="https://www.weatherapi.com/"
                target="_blank"
                rel="noopener noreferrer"
                title="Free Weather API"
                className="mt-2 inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
              >
                Powered by WeatherAPI.com
                <ExternalLink className="h-3 w-3" />
              </a>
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
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs text-sky-950"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
            <span>
              <strong>Informational Forecast Notice:</strong> Weather data is
              provided for trip-planning guidance only and carries uncertainty.
              Do not rely on it for safety-critical, emergency, aviation, or
              maritime decisions.
            </span>
          </div>

          {/* Trip Destination Switcher */}
          {tripDestinations.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                Select Trip Destination
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {tripDestinations.map((dest) => {
                  const selected =
                    activeQuery.toLowerCase() === dest.toLowerCase();
                  return (
                    <button
                      key={dest}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setSelectedQueryOverride(dest);
                        setCustomCityInput("");
                      }}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        selected
                          ? "bg-teal-700 text-white"
                          : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                      }`}
                    >
                      {dest}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom City Forecast Lookup */}
          <form
            onSubmit={handleCustomSubmit}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row"
          >
            <div className="relative flex-1">
              <label htmlFor="weather-city-input" className="sr-only">
                Check live weather for another city
              </label>
              <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
              <input
                id="weather-city-input"
                type="text"
                value={customCityInput}
                onChange={(e) => setCustomCityInput(e.target.value)}
                placeholder="Or check another destination (e.g., Udaipur, Rishikesh, Kochi)"
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </div>
            <button
              type="submit"
              disabled={customCityInput.trim().length < 2 || isLoading}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
            >
              <Search className="h-3.5 w-3.5" />
              Check 3-Day Forecast
            </button>
          </form>
        </section>

        {/* Planned Trip Dates Reminder */}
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

        {/* Live 3-Day Forecast States */}
        {activeQuery.length < 2 ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <CloudSun className="mx-auto h-7 w-7 text-stone-400" />
            <p className="mt-2 text-sm font-bold text-stone-900">
              Select a trip or enter a destination above
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Enter a city or save a trip in Trip Planner to load a live 3-day
              WeatherAPI forecast.
            </p>
          </section>
        ) : isLoading ? (
          <section
            aria-live="polite"
            className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-stone-200 bg-white p-10 text-center shadow-sm"
          >
            <Loader2 className="h-7 w-7 animate-spin text-teal-700" />
            <p className="text-sm font-semibold text-stone-800">
              Loading live 3-day forecast for {activeQuery}...
            </p>
          </section>
        ) : activeResult && !activeResult.ok ? (
          <section
            role="alert"
            className="rounded-3xl border border-amber-200 bg-amber-50/80 p-6 shadow-sm"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                {activeResult.reason === "missing_key" ? (
                  <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />
                ) : (
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
                )}
                <div>
                  <h2 className="text-sm font-bold text-stone-900">
                    {activeResult.reason === "missing_key"
                      ? "WeatherAPI Key Required for Live Forecasts"
                      : activeResult.reason === "no_results"
                      ? `No Live Forecast Location Found for "${activeQuery}"`
                      : "Live Weather Forecast Unavailable"}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-stone-700">
                    {activeResult.message}
                  </p>
                  {activeResult.reason === "missing_key" && (
                    <p className="mt-1.5 text-xs text-stone-600">
                      Add <code>WEATHERAPI_API_KEY</code> on the server (in{" "}
                      <code>.env.local</code> for local dev or your hosting
                      environment variables) and refresh. A general non-weather
                      packing checklist remains available below.
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Live Forecast
              </button>
            </div>
          </section>
        ) : activeResult?.ok && activeResult.report ? (
          <section className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-3 border-b border-stone-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-stone-900 sm:text-xl">
                    {activeResult.report.locationName}
                    {activeResult.report.region
                      ? `, ${activeResult.report.region}`
                      : ""}
                  </h2>
                  {activeResult.report.country && (
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700">
                      {activeResult.report.country}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  WeatherAPI updated:{" "}
                  <strong className="text-stone-700">
                    {activeResult.report.current.lastUpdated}
                  </strong>{" "}
                  ·{" "}
                  {activeResult.report.cached
                    ? "Cached server result (≤ 30 min)"
                    : "Fresh live fetch"}{" "}
                  · Retrieved{" "}
                  {new Intl.DateTimeFormat("en-IN", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(new Date(activeResult.report.retrievedAt))}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>

            {/* Current Conditions */}
            <div className="grid gap-3 rounded-2xl border border-teal-200/70 bg-teal-50/40 p-4 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-900">
                  Current Conditions
                </p>
                <p className="mt-1 text-2xl font-bold text-stone-900">
                  {activeResult.report.current.tempC}°C
                </p>
                <p className="text-xs font-medium text-stone-700">
                  {activeResult.report.current.conditionText}
                </p>
              </div>
              <div className="text-xs">
                <p className="font-semibold text-stone-600">Feels Like</p>
                <p className="mt-1 text-base font-bold text-stone-900">
                  {activeResult.report.current.feelsLikeC}°C
                </p>
              </div>
              <div className="text-xs">
                <p className="flex items-center gap-1 font-semibold text-stone-600">
                  <Droplets className="h-3.5 w-3.5 text-sky-700" />
                  Humidity
                </p>
                <p className="mt-1 text-base font-bold text-stone-900">
                  {activeResult.report.current.humidity}%
                </p>
              </div>
              <div className="text-xs">
                <p className="flex items-center gap-1 font-semibold text-stone-600">
                  <Wind className="h-3.5 w-3.5 text-teal-700" />
                  Wind
                </p>
                <p className="mt-1 text-base font-bold text-stone-900">
                  {activeResult.report.current.windKph} km/h
                </p>
              </div>
            </div>

            {/* 3-Day Forecast Cards */}
            <div className="grid gap-4 md:grid-cols-3">
              {activeResult.report.forecastDays.map((day) => (
                <article
                  key={day.date}
                  className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4 text-xs"
                >
                  <p className="font-bold text-stone-900">
                    {formatLocalDate(day.date, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                  </p>
                  <p className="mt-1 font-semibold text-teal-800">
                    {day.conditionText}
                  </p>
                  <div className="mt-3 space-y-1.5 text-stone-700">
                    <p className="flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <ThermometerSun className="h-3.5 w-3.5 text-amber-700" />
                        Min / Max
                      </span>
                      <strong className="text-stone-900">
                        {day.minTempC}°C / {day.maxTempC}°C
                      </strong>
                    </p>
                    <p className="flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Umbrella className="h-3.5 w-3.5 text-sky-700" />
                        Rain Chance / Precip
                      </span>
                      <strong className="text-stone-900">
                        {day.chanceOfRainPct !== null
                          ? `${day.chanceOfRainPct}%`
                          : "—"}
                        {" · "}
                        {day.totalPrecipMm} mm
                      </strong>
                    </p>
                    <p className="flex items-center justify-between">
                      <span>Max Wind / UV</span>
                      <strong className="text-stone-900">
                        {day.maxWindKph} km/h · UV {day.uv}
                      </strong>
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {/* Weather-Based or General Packing Guidance */}
        <section className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          {weatherPackingAdvice ? (
            weatherPackingAdvice.coverage === "out_of_range" ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                    General Packing Checklist
                  </h2>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-950">
                    Trip Beyond 3-Day Forecast Range
                  </span>
                </div>
                <div
                  role="note"
                  className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950"
                >
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
                  <span>{weatherPackingAdvice.coverageMessage}</span>
                </div>
                <p className="text-xs text-stone-500">
                  The items below are a general travel checklist only and do not
                  reflect forecasted weather for your{" "}
                  {weatherPackingAdvice.tripLabel} dates.
                </p>
                <ul className="space-y-2 rounded-2xl border border-stone-200 bg-stone-50/50 p-4 text-xs text-stone-700 sm:text-sm">
                  {GENERAL_PACKING_ITEMS.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="text-teal-700" aria-hidden="true">
                        •
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                    WeatherAPI-Based Packing Suggestions
                  </h2>
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-teal-800 ring-1 ring-teal-200">
                    {weatherPackingAdvice.coverage === "partial"
                      ? "3-Day Forecast Window Only"
                      : "Derived from Live 3-Day Forecast"}
                  </span>
                </div>
                <p className="text-xs text-stone-600">
                  {weatherPackingAdvice.coverageMessage}
                </p>

                <ul className="space-y-2 rounded-2xl border border-teal-200/70 bg-teal-50/40 p-4 text-xs text-stone-800 sm:text-sm">
                  {weatherPackingAdvice.forecastWindowTips.map((tip) => (
                    <li key={tip} className="flex gap-2">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>

                <div className="space-y-2 border-t border-stone-100 pt-3">
                  <p className="text-xs font-bold text-stone-800">
                    {weatherPackingAdvice.coverage === "partial"
                      ? "General Checklist (for trip days beyond the 3-day WeatherAPI window)"
                      : "Everyday Travel Essentials"}
                  </p>
                  <ul className="space-y-1.5 text-xs text-stone-600">
                    {GENERAL_PACKING_ITEMS.map((item) => (
                      <li key={item} className="flex gap-2">
                        <span className="text-teal-700" aria-hidden="true">
                          •
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                  General Packing Checklist
                </h2>
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-stone-700">
                  General Guidance — Not Forecast-Specific
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Load a live 3-day WeatherAPI forecast above to generate
                weather-based suggestions when your trip dates fall within the
                short forecast window. Until then, use this general checklist.
              </p>
              <ul className="space-y-2 rounded-2xl border border-stone-200 bg-stone-50/50 p-4 text-xs text-stone-700 sm:text-sm">
                {GENERAL_PACKING_ITEMS.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="text-teal-700" aria-hidden="true">
                      •
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
