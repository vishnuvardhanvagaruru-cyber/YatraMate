"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  Bookmark,
  Bot,
  CalendarPlus,
  Clock,
  CloudSun,
  ExternalLink,
  Info,
  KeyRound,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { CATEGORY_META } from "@/data/mockData";
import {
  generateLocalAssistantReply,
  type AssistantReply,
} from "@/lib/assistant";
import { openDirectionsWithPermission } from "@/lib/maps";
import {
  fetchOsmPlacesClient,
  formatOsmRetrievedLabel,
} from "@/lib/osmClient";
import {
  buildWeatherApiPackingAdvice,
  type WeatherPackingAdvice,
} from "@/lib/packing";
import { addPlaceToTripDay, isPlaceInDay } from "@/lib/trips";
import type { LiveWeatherReport, WeatherErrorReason } from "@/lib/weatherServer";
import type { Place, PlaceCategory } from "@/types/travel";

interface TurnPlaceSearchState {
  city: string;
  category: PlaceCategory | "all";
  label: string;
  status: "needs_city" | "loading" | "success" | "error";
  places: Place[];
  cityDisplayName: string | null;
  retrievalMeta: {
    cached: boolean;
    retrievedAt: string;
  } | null;
  errorReason?: string;
  errorMessage?: string;
  showAll?: boolean;
}

interface TurnWeatherState {
  city: string;
  status: "needs_city" | "loading" | "success" | "error";
  report?: LiveWeatherReport;
  advice?: WeatherPackingAdvice;
  errorReason?: WeatherErrorReason;
  errorMessage?: string;
}

interface ChatTurn {
  id: string;
  prompt: string;
  reply: AssistantReply;
  placeSearch: TurnPlaceSearchState | null;
  weatherSearch: TurnWeatherState | null;
}

const QUICK_PROMPTS = [
  "Suggest stops for this day",
  "Check my trip budget",
  "What should I pack for the season?",
  "Recommend temples & darshan planning tips",
  "Recommend local food stops",
];

export function AssistantView() {
  const {
    trips,
    savedPlaceIds,
    travelPreferences: preferences,
    saveTrip,
    toggleSavePlace,
  } = useYatraMate();

  const [selectedTripId, setSelectedTripId] = useState("");
  const [selectedDay, setSelectedDay] = useState(1);
  const [fallbackCity, setFallbackCity] = useState("");
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [turnCityInputs, setTurnCityInputs] = useState<Record<string, string>>(
    {}
  );
  const [busyPlaceId, setBusyPlaceId] = useState<string | null>(null);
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

  const runLiveTurnSearch = async (
    turnId: string,
    city: string,
    category: PlaceCategory | "all"
  ) => {
    const cleanedCity = city.trim();
    if (cleanedCity.length < 2) {
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === turnId && turn.placeSearch
            ? {
                ...turn,
                placeSearch: {
                  ...turn.placeSearch,
                  city: cleanedCity,
                  status: "error",
                  places: [],
                  cityDisplayName: null,
                  retrievalMeta: null,
                  errorReason: "invalid_query",
                  errorMessage:
                    "Enter at least 2 characters for a destination city to search live Geoapify places.",
                },
              }
            : turn
        )
      );
      return;
    }

    setTurns((prev) =>
      prev.map((turn) =>
        turn.id === turnId && turn.placeSearch
          ? {
              ...turn,
              placeSearch: {
                ...turn.placeSearch,
                city: cleanedCity,
                status: "loading",
                errorReason: undefined,
                errorMessage: undefined,
              },
            }
          : turn
      )
    );

    const res = await fetchOsmPlacesClient(cleanedCity, category, {
      stripSampleCatalogNote: true,
    });

    setTurns((prev) =>
      prev.map((turn) => {
        if (turn.id !== turnId || !turn.placeSearch) return turn;
        if (!res.ok) {
          return {
            ...turn,
            placeSearch: {
              ...turn.placeSearch,
              status: "error",
              places: [],
              cityDisplayName: null,
              retrievalMeta: null,
              errorReason: res.reason,
              errorMessage: res.message,
            },
          };
        }
        return {
          ...turn,
          placeSearch: {
            ...turn.placeSearch,
            status: "success",
            places: res.places,
            cityDisplayName: res.cityDisplayName,
            retrievalMeta: res.retrievedAt
              ? { cached: res.cached, retrievedAt: res.retrievedAt }
              : null,
            errorReason: undefined,
            errorMessage: undefined,
          },
        };
      })
    );
  };

  const runLiveWeatherForTurn = async (turnId: string, city: string) => {
    const cleanedCity = city.trim();
    if (cleanedCity.length < 2) return;

    setTurns((prev) =>
      prev.map((turn) =>
        turn.id === turnId && turn.weatherSearch
          ? {
              ...turn,
              weatherSearch: {
                ...turn.weatherSearch,
                city: cleanedCity,
                status: "loading",
                errorReason: undefined,
                errorMessage: undefined,
              },
            }
          : turn
      )
    );

    try {
      const params = new URLSearchParams({ q: cleanedCity });
      const res = await fetch(`/api/weather?${params.toString()}`);
      const data = (await res.json()) as
        | { ok: true; report: LiveWeatherReport }
        | { ok: false; reason?: WeatherErrorReason; message?: string };

      if (!res.ok || !data.ok) {
        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === turnId && turn.weatherSearch
              ? {
                  ...turn,
                  weatherSearch: {
                    ...turn.weatherSearch,
                    status: "error",
                    errorReason: (!data.ok && data.reason) || "provider_error",
                    errorMessage:
                      (!data.ok && data.message) ||
                      "Could not retrieve a live WeatherAPI forecast.",
                  },
                }
              : turn
          )
        );
        return;
      }

      const matchingTripForCity =
        targetTrip &&
        targetTrip.destination
          .toLowerCase()
          .includes(cleanedCity.toLowerCase().split(",")[0].trim())
          ? targetTrip
          : null;
      const advice = buildWeatherApiPackingAdvice(
        data.report,
        matchingTripForCity
      );

      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === turnId && turn.weatherSearch
            ? {
                ...turn,
                weatherSearch: {
                  ...turn.weatherSearch,
                  status: "success",
                  report: data.report,
                  advice,
                },
              }
            : turn
        )
      );
    } catch {
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === turnId && turn.weatherSearch
            ? {
                ...turn,
                weatherSearch: {
                  ...turn.weatherSearch,
                  status: "error",
                  errorReason: "provider_error",
                  errorMessage:
                    "Could not reach /api/weather. Showing general checklist only.",
                },
              }
            : turn
        )
      );
    }
  };

  const askAssistant = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const reply = generateLocalAssistantReply({
      prompt: trimmed,
      trip: targetTrip,
      dayNumber: effectiveDay,
      preferences,
    });

    const turnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const activeCity = (targetTrip?.destination ?? fallbackCity).trim();

    let placeSearch: TurnPlaceSearchState | null = null;
    if (reply.placeSearchRequest) {
      placeSearch = {
        city: activeCity,
        category: reply.placeSearchRequest.category,
        label: reply.placeSearchRequest.label,
        status: activeCity.length >= 2 ? "loading" : "needs_city",
        places: [],
        cityDisplayName: null,
        retrievalMeta: null,
        showAll: false,
      };
    }

    let weatherSearch: TurnWeatherState | null = null;
    if (reply.weatherCheckRequested) {
      weatherSearch = {
        city: activeCity,
        status: activeCity.length >= 2 ? "loading" : "needs_city",
      };
    }

    setTurns((prev) => [
      { id: turnId, prompt: trimmed, reply, placeSearch, weatherSearch },
      ...prev,
    ]);
    setPrompt("");

    if (reply.placeSearchRequest && activeCity.length >= 2) {
      void runLiveTurnSearch(
        turnId,
        activeCity,
        reply.placeSearchRequest.category
      );
    }
    if (reply.weatherCheckRequested && activeCity.length >= 2) {
      void runLiveWeatherForTurn(turnId, activeCity);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askAssistant(prompt);
  };

  const handleToggleSave = async (placeId: string) => {
    const res = await toggleSavePlace(placeId);
    if (!res.ok && res.message) {
      setStatusMessage({ tone: "warning", text: res.message });
    }
  };

  const handleDirections = async (place: Place) => {
    const res = await openDirectionsWithPermission({
      placeName: place.name,
      destination: place.destination,
      address: place.address,
      coordinates: place.coordinates,
    });
    setStatusMessage({ tone: "info", text: res.message });
  };

  const handleAddSuggestedPlace = async (place: Place) => {
    if (!targetTrip) {
      setStatusMessage({
        tone: "warning",
        text: "Create a trip in Trip Planner first to add places to an itinerary day.",
      });
      return;
    }

    const added = addPlaceToTripDay(targetTrip, effectiveDay, place);
    if (!added.added) {
      setStatusMessage({ tone: "warning", text: added.message });
      return;
    }

    setBusyPlaceId(place.id);
    const res = await saveTrip(added.trip);
    setBusyPlaceId(null);

    if (!res.ok) {
      setStatusMessage({
        tone: "warning",
        text: res.conflict
          ? `${res.message} Target trip refreshed to the latest cloud version.`
          : res.message,
      });
      return;
    }

    setStatusMessage({
      tone: "success",
      text: `Added "${place.name}" to ${targetTrip.destination} — Day ${effectiveDay}.`,
    });
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  Travel Assistant
                </h1>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
                  Rule-Based Planner + Live Geoapify Places
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Trip budgets, day pacing, and packing checklists use free local
                rule-based logic (no paid AI API). When you ask for places,
                temples, or food, recommendations are fetched live via the
                server-side Geoapify Places API ({preferences.travelStyle} ·{" "}
                {preferences.budgetPreference} · {preferences.foodPreference}).{" "}
                <Link
                  href="/profile"
                  className="font-semibold text-teal-700 hover:underline"
                >
                  Edit preferences
                </Link>
              </p>
            </div>

            {targetTrip ? (
              <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:flex sm:items-center">
                <div>
                  <label
                    htmlFor="assistant-trip-select"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Context Trip
                  </label>
                  <select
                    id="assistant-trip-select"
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
                    htmlFor="assistant-day-select"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Target Day
                  </label>
                  <select
                    id="assistant-day-select"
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
              <div className="shrink-0">
                <label
                  htmlFor="assistant-fallback-city"
                  className="block text-[11px] font-semibold text-stone-500"
                >
                  Destination City (for live places)
                </label>
                <input
                  id="assistant-fallback-city"
                  type="text"
                  value={fallbackCity}
                  onChange={(e) => setFallbackCity(e.target.value)}
                  placeholder="e.g., Jaipur, Varanasi"
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 sm:w-52"
                />
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-5 flex flex-col gap-2.5 sm:flex-row"
          >
            <label htmlFor="assistant-prompt" className="sr-only">
              Ask the travel assistant
            </label>
            <input
              id="assistant-prompt"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask about stops for Day 1, budget, packing, temples, or food..."
              className="flex-1 rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            />
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <Send className="h-4 w-4" />
              Ask Planner
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => askAssistant(chip)}
                className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-teal-300 hover:bg-teal-50/50"
              >
                <Sparkles className="h-3 w-3 text-teal-700" />
                {chip}
              </button>
            ))}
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

        {turns.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <Bot className="mx-auto h-8 w-8 text-teal-700" />
            <p className="mt-2 text-sm font-bold text-stone-900">
              Tap a quick question above or type your own
            </p>
            <p className="mx-auto mt-1.5 max-w-xl text-xs text-stone-500">
              Budget checks, packing checklists, and pacing run locally via free
              rule-based rules on your trip data (no paid AI API). Place, food,
              and temple suggestions query the live Geoapify Places API on
              demand without sample place fallbacks or invented timings/prices.
            </p>
          </section>
        ) : (
          <div className="space-y-4">
            {turns.map((turn) => {
              const ps = turn.placeSearch;
              const isMissingKey = ps?.errorReason === "missing_key";
              const isQuota =
                ps?.errorReason === "quota_exceeded" ||
                ps?.errorReason === "rate_limit";
              const displayedPlaces =
                ps?.status === "success"
                  ? ps.showAll
                    ? ps.places
                    : ps.places.slice(0, 6)
                  : [];

              return (
                <article
                  key={turn.id}
                  className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
                >
                  <div className="rounded-2xl bg-stone-100 px-3.5 py-2 text-xs font-semibold text-stone-800">
                    You: {turn.prompt}
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-bold text-stone-900">
                      {turn.reply.summary}
                    </p>
                    <ul className="space-y-1.5 text-xs leading-relaxed text-stone-700 sm:text-sm">
                      {turn.reply.bullets.map((bullet) => (
                        <li key={bullet} className="flex gap-2">
                          <span className="text-teal-700" aria-hidden="true">
                            •
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {turn.weatherSearch && (
                    <div className="space-y-3 border-t border-stone-100 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-800">
                          <CloudSun className="h-4 w-4 text-teal-700" />
                          WeatherAPI 3-Day Forecast Check
                        </p>
                        <a
                          href="https://www.weatherapi.com/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
                        >
                          Powered by WeatherAPI.com
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>

                      {turn.weatherSearch.status === "needs_city" && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const cityVal = turnCityInputs[turn.id] ?? "";
                            void runLiveWeatherForTurn(turn.id, cityVal);
                          }}
                          className="flex flex-col gap-2 rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 p-4 sm:flex-row sm:items-center"
                        >
                          <div className="relative flex-1">
                            <label
                              htmlFor={`turn-weather-city-${turn.id}`}
                              className="sr-only"
                            >
                              Destination city for live WeatherAPI check
                            </label>
                            <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                            <input
                              id={`turn-weather-city-${turn.id}`}
                              type="text"
                              value={turnCityInputs[turn.id] ?? ""}
                              onChange={(e) =>
                                setTurnCityInputs((prev) => ({
                                  ...prev,
                                  [turn.id]: e.target.value,
                                }))
                              }
                              placeholder="Enter a city to check live 3-day WeatherAPI forecast..."
                              className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-9 pr-3 text-xs text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                            />
                          </div>
                          <button
                            type="submit"
                            className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                          >
                            Check 3-Day Forecast
                          </button>
                        </form>
                      )}

                      {turn.weatherSearch.status === "loading" && (
                        <div
                          role="status"
                          className="flex items-center gap-2 rounded-2xl border border-teal-200 bg-teal-50/60 px-4 py-3 text-xs font-medium text-stone-800"
                        >
                          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                          <span>
                            Checking live 3-day WeatherAPI forecast for{" "}
                            {turn.weatherSearch.city}...
                          </span>
                        </div>
                      )}

                      {turn.weatherSearch.status === "error" && (
                        <div
                          role="alert"
                          className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 sm:flex-row sm:items-center"
                        >
                          <div>
                            <p className="font-bold">
                              Live WeatherAPI Forecast Unavailable
                            </p>
                            <p className="mt-0.5 text-amber-900">
                              {turn.weatherSearch.errorMessage} Rely on the
                              general packing checklist above only.
                            </p>
                          </div>
                          {turn.weatherSearch.city.length >= 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                void runLiveWeatherForTurn(
                                  turn.id,
                                  turn.weatherSearch!.city
                                )
                              }
                              className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-xl bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Retry
                            </button>
                          )}
                        </div>
                      )}

                      {turn.weatherSearch.status === "success" &&
                        turn.weatherSearch.advice &&
                        turn.weatherSearch.report && (
                          <div className="space-y-2 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-xs">
                            <p className="font-semibold text-stone-900">
                              {turn.weatherSearch.advice.coverageMessage}
                            </p>
                            {turn.weatherSearch.advice.coverage ===
                            "out_of_range" ? (
                              <p className="text-amber-900">
                                Use the general packing checklist above—it does
                                not reflect forecasted weather for your trip
                                dates.
                              </p>
                            ) : (
                              <ul className="space-y-1 text-stone-700">
                                {turn.weatherSearch.advice.forecastWindowTips.map(
                                  (tip) => (
                                    <li key={tip} className="flex gap-2">
                                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                                      <span>{tip}</span>
                                    </li>
                                  )
                                )}
                              </ul>
                            )}
                            <p className="text-[11px] text-stone-500">
                              WeatherAPI updated:{" "}
                              {turn.weatherSearch.report.current.lastUpdated} ·{" "}
                              <Link
                                href="/weather"
                                className="font-semibold text-teal-700 hover:underline"
                              >
                                Open full Weather view
                              </Link>
                            </p>
                          </div>
                        )}
                    </div>
                  )}

                  {ps && (
                    <div className="space-y-3 border-t border-stone-100 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-bold text-stone-800">
                            {ps.label}
                            {ps.cityDisplayName
                              ? ` near ${ps.cityDisplayName}`
                              : ps.city
                              ? ` near ${ps.city}`
                              : ""}
                          </p>
                          {ps.retrievalMeta && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700">
                              <Clock className="h-3 w-3 text-teal-700" />
                              {formatOsmRetrievedLabel(
                                ps.retrievalMeta.cached,
                                ps.retrievalMeta.retrievedAt
                              )}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <a
                            href="https://www.geoapify.com/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
                          >
                            Powered by Geoapify
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          <a
                            href="https://www.openstreetmap.org/copyright"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
                          >
                            © OpenStreetMap contributors
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>

                      {ps.status === "needs_city" && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const cityVal = turnCityInputs[turn.id] ?? "";
                            void runLiveTurnSearch(
                              turn.id,
                              cityVal,
                              ps.category
                            );
                          }}
                          className="flex flex-col gap-2 rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 p-4 sm:flex-row sm:items-center"
                        >
                          <div className="relative flex-1">
                            <label
                              htmlFor={`turn-city-${turn.id}`}
                              className="sr-only"
                            >
                              Destination city for live search
                            </label>
                            <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                            <input
                              id={`turn-city-${turn.id}`}
                              type="text"
                              value={turnCityInputs[turn.id] ?? ""}
                              onChange={(e) =>
                                setTurnCityInputs((prev) => ({
                                  ...prev,
                                  [turn.id]: e.target.value,
                                }))
                              }
                              placeholder="Enter a city (e.g., Jaipur, Varanasi) for live places..."
                              className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-9 pr-3 text-xs text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                            />
                          </div>
                          <button
                            type="submit"
                            className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                          >
                            Search Live Places
                          </button>
                        </form>
                      )}

                      {ps.status === "loading" && (
                        <div
                          role="status"
                          className="flex items-center gap-2 rounded-2xl border border-teal-200 bg-teal-50/60 px-4 py-3 text-xs font-medium text-stone-800"
                        >
                          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                          <span>
                            Fetching live Geoapify / OpenStreetMap places near{" "}
                            {ps.city}...
                          </span>
                        </div>
                      )}

                      {ps.status === "error" && (
                        <div
                          role="alert"
                          className={`flex flex-col items-start justify-between gap-3 rounded-2xl border p-4 text-xs sm:flex-row sm:items-center ${
                            isMissingKey || isQuota
                              ? "border-amber-300 bg-amber-50/80 text-amber-950"
                              : "border-rose-200 bg-rose-50/70 text-rose-950"
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            {isMissingKey ? (
                              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                            ) : (
                              <AlertCircle
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  isQuota ? "text-amber-700" : "text-rose-700"
                                }`}
                              />
                            )}
                            <div>
                              <p className="font-bold">
                                {isMissingKey
                                  ? "Server Geoapify API Key Not Configured"
                                  : isQuota
                                  ? "Geoapify Quota or Rate Limit Reached"
                                  : "Live Place Recommendations Unavailable"}
                              </p>
                              <p className="mt-0.5 opacity-90">
                                {ps.errorMessage}
                              </p>
                            </div>
                          </div>
                          {ps.city.length >= 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                void runLiveTurnSearch(
                                  turn.id,
                                  ps.city,
                                  ps.category
                                )
                              }
                              className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-white ${
                                isMissingKey || isQuota
                                  ? "bg-amber-800 hover:bg-amber-900"
                                  : "bg-rose-800 hover:bg-rose-900"
                              }`}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Retry
                            </button>
                          )}
                        </div>
                      )}

                      {ps.status === "success" && ps.places.length === 0 && (
                        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-dashed border-stone-300 bg-stone-50/60 p-4 text-xs text-stone-700 sm:flex-row sm:items-center">
                          <div>
                            <p className="font-bold text-stone-900">
                              No live Geoapify places found near{" "}
                              {ps.cityDisplayName || ps.city}
                            </p>
                            <p className="mt-0.5 text-stone-500">
                              No sample places are substituted. Try{" "}
                              <Link
                                href="/explore"
                                className="font-semibold text-teal-700 hover:underline"
                              >
                                Explore
                              </Link>{" "}
                              with All Categories or a broader destination name.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void runLiveTurnSearch(
                                turn.id,
                                ps.city,
                                ps.category
                              )
                            }
                            className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Retry
                          </button>
                        </div>
                      )}

                      {ps.status === "success" && displayedPlaces.length > 0 && (
                        <div className="space-y-3">
                          <div className="grid gap-3 sm:grid-cols-2">
                            {displayedPlaces.map((place) => {
                              const meta = CATEGORY_META[place.category];
                              const isSaved = savedPlaceIds.includes(place.id);
                              const alreadyInDay = targetDayObj
                                ? isPlaceInDay(targetDayObj, place)
                                : false;

                              return (
                                <div
                                  key={place.id}
                                  className="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs"
                                >
                                  <div>
                                    <div className="flex items-start justify-between gap-2">
                                      <span
                                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${meta.badgeClass}`}
                                      >
                                        {meta.label}
                                      </span>
                                      <button
                                        type="button"
                                        aria-label={
                                          isSaved
                                            ? `Remove ${place.name} from saved places`
                                            : `Save ${place.name}`
                                        }
                                        onClick={() =>
                                          void handleToggleSave(place.id)
                                        }
                                        className={`inline-flex min-h-7 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                                          isSaved
                                            ? "bg-teal-50 text-teal-800 ring-1 ring-teal-200"
                                            : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
                                        }`}
                                      >
                                        <Bookmark
                                          className={`h-3 w-3 ${
                                            isSaved ? "fill-teal-700" : ""
                                          }`}
                                        />
                                        {isSaved ? "Saved" : "Save"}
                                      </button>
                                    </div>

                                    <p className="mt-2 font-bold text-stone-900">
                                      {place.name}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-stone-500">
                                      {place.address || place.destination}
                                    </p>

                                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-stone-600">
                                      {place.osmMeta?.openingHours ? (
                                        <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 ring-1 ring-stone-200">
                                          <Clock className="h-3 w-3 text-teal-700" />
                                          {place.osmMeta.openingHours}
                                        </span>
                                      ) : (
                                        <span className="rounded-lg bg-white px-2 py-0.5 ring-1 ring-stone-200">
                                          Hours: Not available (verify
                                          locally/officially)
                                        </span>
                                      )}
                                      {place.osmMeta?.cuisine && (
                                        <span className="rounded-lg bg-white px-2 py-0.5 ring-1 ring-stone-200">
                                          Cuisine: {place.osmMeta.cuisine}
                                        </span>
                                      )}
                                      {place.osmMeta?.dietVegetarian && (
                                        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800 ring-1 ring-emerald-200">
                                          Veg: {place.osmMeta.dietVegetarian}
                                        </span>
                                      )}
                                      <span className="rounded-lg bg-white px-2 py-0.5 ring-1 ring-stone-200">
                                        Fee/Price: Not available (check locally)
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/70 pt-2.5">
                                    <button
                                      type="button"
                                      onClick={() => void handleDirections(place)}
                                      className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                                    >
                                      <Navigation className="h-3 w-3 text-teal-700" />
                                      Directions
                                    </button>

                                    <button
                                      type="button"
                                      disabled={
                                        !targetTrip ||
                                        alreadyInDay ||
                                        busyPlaceId === place.id
                                      }
                                      onClick={() =>
                                        void handleAddSuggestedPlace(place)
                                      }
                                      className={`inline-flex min-h-8 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold ${
                                        !targetTrip || alreadyInDay
                                          ? "cursor-not-allowed bg-stone-200/70 text-stone-600"
                                          : "bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60"
                                      }`}
                                    >
                                      <CalendarPlus className="h-3.5 w-3.5" />
                                      {alreadyInDay
                                        ? `In Day ${effectiveDay}`
                                        : busyPlaceId === place.id
                                        ? "Adding..."
                                        : `Add to Day ${effectiveDay}`}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {ps.places.length > 6 && (
                            <button
                              type="button"
                              onClick={() =>
                                setTurns((prev) =>
                                  prev.map((t) =>
                                    t.id === turn.id && t.placeSearch
                                      ? {
                                          ...t,
                                          placeSearch: {
                                            ...t.placeSearch,
                                            showAll: !t.placeSearch.showAll,
                                          },
                                        }
                                      : t
                                  )
                                )
                              }
                              className="text-xs font-semibold text-teal-700 hover:underline"
                            >
                              {ps.showAll
                                ? "Show fewer places"
                                : `Show all ${ps.places.length} live places`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
