"use client";

import Link from "next/link";
import {
  useCallback, useEffect, useMemo, useRef, useState,
  type SetStateAction,
} from "react";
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
  Plus,
  Square,
  Trash2,
  Send,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AssistantMessage } from "@/components/AssistantMessage";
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
import {
  assistantThreadsKey,
  loadAssistantThreads,
  readAssistantStream,
  saveAssistantThreads,
  type StoredAssistantThread,
} from "@/lib/assistantThreads";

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
  answerStatus: "loading" | "success" | "error" | "stopped";
  answerError?: string;
  placeSearch: TurnPlaceSearchState | null;
  weatherSearch: TurnWeatherState | null;
}

interface AssistantHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

interface AssistantApiResult {
  ok: boolean;
  answer?: string;
  reason?: string;
  message?: string;
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: number;
  turns: ChatTurn[];
}

function newChatId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function newChatThread(): ChatThread {
  return {
    id: newChatId(),
    title: "New chat",
    updatedAt: Date.now(),
    turns: [],
  };
}

function restoreThread(thread: StoredAssistantThread): ChatThread {
  return {
    ...thread,
    turns: thread.turns.slice().reverse().map((turn) => ({
      id: turn.id,
      prompt: turn.prompt,
      reply: { summary: turn.answer, bullets: [], placeSearchRequest: null },
      answerStatus: "success",
      placeSearch: null,
      weatherSearch: null,
    })),
  };
}

const QUICK_PROMPTS = [
  "Suggest stops for this day",
  "Check my trip budget",
  "What should I pack for the season?",
  "Recommend temples & darshan planning tips",
  "Recommend local food stops",
];

export function AssistantView() {
  const { user, authLoading } = useYatraMate();
  const storageKey = authLoading ? null : assistantThreadsKey(user?.id);
  return <AssistantWorkspace key={storageKey ?? "auth-loading"} storageKey={storageKey} />;
}

function AssistantWorkspace({ storageKey }: { storageKey: string | null }) {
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
  const [threads, setThreads] = useState<ChatThread[]>([
    { id: "draft", title: "New chat", updatedAt: 0, turns: [] },
  ]);
  const [activeThreadId, setActiveThreadId] = useState("draft");
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [deleteThreadId, setDeleteThreadId] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const composerRef = useRef<HTMLElement | null>(null);
  const turns = threads.find((thread) => thread.id === activeThreadId)?.turns ?? [];
  const setTurns = useCallback((update: SetStateAction<ChatTurn[]>) => {
    setThreads((previous) => previous.map((thread) => {
      if (thread.id !== activeThreadId) return thread;
      const next = typeof update === "function" ? update(thread.turns) : update;
      const changed = next.length !== thread.turns.length ||
        next.some((turn, index) => turn.answerStatus !== thread.turns[index]?.answerStatus);
      return {
        ...thread,
        turns: next,
        title: thread.turns.length ? thread.title : (next[0]?.prompt.slice(0, 60) || "New chat"),
        updatedAt: changed ? Date.now() : thread.updatedAt,
      };
    }));
  }, [activeThreadId]);

  const storedThreadsJson = useMemo(() => JSON.stringify(
    threads.flatMap((thread): StoredAssistantThread[] => {
      const completed = thread.turns.slice().reverse()
        .filter((turn) => (turn.answerStatus === "success" || turn.answerStatus === "stopped") && turn.reply.summary)
        .map((turn) => ({ id: turn.id, prompt: turn.prompt, answer: turn.reply.summary }));
      return completed.length ? [{ ...thread, turns: completed }] : [];
    })
  ), [threads]);
  useEffect(() => {
    if (!storageKey) return;
    const hydration = window.setTimeout(() => {
      const saved = loadAssistantThreads(storageKey).map(restoreThread);
      if (saved.length) {
        setThreads(saved);
        setActiveThreadId(saved[0].id);
      }
      setHistoryLoaded(true);
    }, 0);
    return () => window.clearTimeout(hydration);
  }, [storageKey]);
  useEffect(() => {
    if (!storageKey || !historyLoaded) return;
    const saved = saveAssistantThreads(storageKey, JSON.parse(storedThreadsJson) as StoredAssistantThread[]);
    const notification = window.setTimeout(() => setStorageWarning(!saved), 0);
    return () => window.clearTimeout(notification);
  }, [storageKey, historyLoaded, storedThreadsJson]);
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (turns.length) composerRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [activeThreadId, turns.length]);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [includeTripContext, setIncludeTripContext] = useState(false);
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

  const askAssistant = async (text: string, retryTurnId?: string) => {
    const trimmed = text.trim();
    if (!trimmed || assistantLoading) return;

    const localPlan = generateLocalAssistantReply({
      prompt: trimmed,
      trip: targetTrip,
      dayNumber: effectiveDay,
      preferences,
    });

    const history: AssistantHistoryMessage[] = turns
      .filter((turn) => turn.answerStatus === "success")
      .slice(0, 4)
      .reverse()
      .flatMap((turn) => [
        { role: "user", content: turn.prompt.slice(0, 1800) },
        { role: "assistant", content: turn.reply.summary.slice(0, 1800) },
      ]);

    const context = includeTripContext
      ? {
          destination: targetTrip?.destination ?? (fallbackCity.trim() || undefined),
          startDate: targetTrip?.startDate,
          days: targetTrip?.days,
          travelers: targetTrip?.travelers,
          budgetInr: targetTrip?.budget,
          targetDay: targetTrip ? effectiveDay : undefined,
          plannedStops: targetDayObj?.activities
            .slice(0, 12)
            .map((activity) => activity.title),
          preferences: {
            travelStyle: preferences.travelStyle,
            budgetPreference: preferences.budgetPreference,
            foodPreference: preferences.foodPreference,
            interests: preferences.interests,
          },
        }
      : undefined;

    const turnId = retryTurnId ?? newChatId();
    const activeCity = (targetTrip?.destination ?? fallbackCity).trim();

    let placeSearch: TurnPlaceSearchState | null = null;
    if (localPlan.placeSearchRequest) {
      placeSearch = {
        city: activeCity,
        category: localPlan.placeSearchRequest.category,
        label: localPlan.placeSearchRequest.label,
        status: activeCity.length >= 2 ? "loading" : "needs_city",
        places: [],
        cityDisplayName: null,
        retrievalMeta: null,
        showAll: false,
      };
    }

    let weatherSearch: TurnWeatherState | null = null;
    if (localPlan.weatherCheckRequested) {
      weatherSearch = {
        city: activeCity,
        status: activeCity.length >= 2 ? "loading" : "needs_city",
      };
    }

    setTurns((prev) => [
      {
        id: turnId,
        prompt: trimmed,
        reply: { ...localPlan, summary: "", bullets: [] },
        answerStatus: "loading",
        placeSearch,
        weatherSearch,
      },
      ...prev.filter((turn) => turn.id !== retryTurnId),
    ]);
    setPrompt("");
    setAssistantLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let answerText = "";

    if (localPlan.placeSearchRequest && activeCity.length >= 2) {
      void runLiveTurnSearch(
        turnId,
        activeCity,
        localPlan.placeSearchRequest.category
      );
    }
    if (localPlan.weatherCheckRequested && activeCity.length >= 2) {
      void runLiveWeatherForTurn(turnId, activeCity);
    }

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: trimmed, history, context, stream: true }),
        signal: controller.signal,
      });
      if (response.ok && response.headers.get("content-type")?.includes("application/x-ndjson")) {
        await readAssistantStream(response, (delta) => {
          answerText += delta;
          const currentText = answerText;
          setTurns((prev) => prev.map((turn) => turn.id === turnId
            ? { ...turn, reply: { ...turn.reply, summary: currentText } }
            : turn));
        });
      } else {
        const data = (await response.json()) as AssistantApiResult;
        if (!response.ok || !data.ok || !data.answer) {
          setTurns((prev) =>
            prev.map((turn) =>
              turn.id === turnId
                ? {
                    ...turn,
                    answerStatus: "error",
                    answerError:
                      data.message ?? "The AI assistant could not answer right now.",
                  }
                : turn
            )
          );
          return;
        }
        answerText = data.answer;
      }
      if (!answerText.trim()) {
        throw new Error("The AI response was empty.");
      }
      const completedAnswer = answerText;
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === turnId
            ? {
                ...turn,
                answerStatus: "success",
                answerError: undefined,
                reply: { ...turn.reply, summary: completedAnswer, bullets: [] },
              }
            : turn
        )
      );
    } catch (error) {
      const stopped = controller.signal.aborted;
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === turnId
            ? {
                ...turn,
                answerStatus: stopped && answerText ? "stopped" : "error",
                answerError: stopped
                  ? "Response stopped."
                  : error instanceof Error && error.message.startsWith("The AI ")
                    ? error.message
                    : "The AI connection was interrupted. Please try again.",
              }
            : turn
        )
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setAssistantLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void askAssistant(prompt);
  };

  const startNewChat = () => {
    if (assistantLoading) return;
    const empty = threads.find((thread) => !thread.turns.length);
    if (empty) {
      setActiveThreadId(empty.id);
    } else if (threads.length < 20) {
      const thread = newChatThread();
      setThreads((previous) => [thread, ...previous]);
      setActiveThreadId(thread.id);
    } else {
      setStatusMessage({ tone: "warning", text: "This browser holds up to 20 chats. Delete a chat to start another." });
    }
    setDeleteThreadId(null);
    setPrompt("");
  };

  const deleteChat = (id: string) => {
    if (assistantLoading) return;
    const remaining = threads.filter((thread) => thread.id !== id);
    const next = remaining.length ? remaining : [newChatThread()];
    setThreads(next);
    if (activeThreadId === id) setActiveThreadId(next[0].id);
    setDeleteThreadId(null);
    setPrompt("");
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
                  AI Travel Assistant · Live Travel Data
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                AI answers are generated by Cloudflare Workers AI. Place and
                weather results are fetched separately from live providers when
                relevant. Your preferences are ready for optional trip context.{" "}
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

          <div className="mt-5 space-y-3 border-t border-stone-100 pt-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="assistant-chat-history" className="block text-xs font-semibold text-stone-600">
                  Chat history on this browser
                </label>
                <select
                  id="assistant-chat-history"
                  value={activeThreadId}
                  disabled={assistantLoading}
                  onChange={(event) => {
                    setActiveThreadId(event.target.value);
                    setDeleteThreadId(null);
                    setPrompt("");
                  }}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800"
                >
                  {threads.map((thread) => (
                    <option key={thread.id} value={thread.id}>{thread.title}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={assistantLoading}
                onClick={startNewChat}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> New chat
              </button>
              <button
                type="button"
                disabled={assistantLoading || !turns.length}
                onClick={() => setDeleteThreadId(activeThreadId)}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-stone-300 px-3 text-sm font-semibold text-stone-700 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            </div>
            {deleteThreadId && (
              <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-900">
                <span>Delete this chat from this browser?</span>
                <button type="button" onClick={() => deleteChat(deleteThreadId)} className="rounded-lg bg-rose-700 px-2 py-1 font-semibold text-white">Delete chat</button>
                <button type="button" onClick={() => setDeleteThreadId(null)} className="rounded-lg border border-rose-300 px-2 py-1">Cancel</button>
              </div>
            )}
            <p className="text-xs text-stone-500">
              Chat text is saved on this browser for this account. Up to 20 chats and 30 exchanges per chat are kept.
            </p>
            {storageWarning && <p role="alert" className="text-xs text-amber-800">Browser storage is unavailable or full. Chat history may not be saved.</p>}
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
              Type a question or choose a suggestion below
            </p>
            <p className="mx-auto mt-1.5 max-w-xl text-xs text-stone-500">
              Ask the AI about routes, budgets, packing, food, temples, or your
              itinerary. Live place and weather lookups appear below when a
              question calls for them; verify timings, prices, and safety-critical
              details with official providers.
            </p>
          </section>
        ) : (
          <div className="space-y-4">
            {turns.slice().reverse().map((turn) => {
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
                    {turn.answerStatus === "loading" && !turn.reply.summary && (
                      <div role="status" className="flex items-center gap-2 text-sm font-semibold text-teal-800">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        YatraMate AI is preparing an answer...
                      </div>
                    )}
                    {turn.answerStatus === "error" && (
                      <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                        <p>{turn.answerError}</p>
                        <button
                          type="button"
                          onClick={() => void askAssistant(turn.prompt, turn.id)}
                          disabled={assistantLoading}
                          className="mt-2 inline-flex min-h-8 items-center gap-1 rounded-lg bg-amber-800 px-2.5 py-1 font-semibold text-white disabled:opacity-50"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Retry AI answer
                        </button>
                      </div>
                    )}
                    {(turn.answerStatus === "success" || turn.answerStatus === "stopped" || turn.answerStatus === "loading" || turn.answerStatus === "error") && turn.reply.summary && (
                      <AssistantMessage text={turn.reply.summary} />
                    )}
                    {turn.answerStatus === "stopped" && <p className="text-xs text-stone-500">Response stopped.</p>}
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
        <section ref={composerRef} className="rounded-3xl border border-stone-200 bg-white px-5 pb-5 shadow-sm">
          <form
            onSubmit={handleSubmit}
            className="mt-5 flex flex-col gap-2.5 sm:flex-row"
          >
            <label htmlFor="assistant-prompt" className="sr-only">
              Ask the travel assistant
            </label>
            <textarea
              id="assistant-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void askAssistant(prompt);
                }
              }}
              rows={2}
              maxLength={1800}
              placeholder="Ask YatraMate AI about your travel plans..."
              disabled={assistantLoading}
              className="min-h-12 flex-1 resize-y rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            />
            {assistantLoading ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-stone-800 px-5 py-2.5 text-sm font-semibold text-white"
              >
                <Square className="h-4 w-4" /> Stop response
              </button>
            ) : <button
              type="submit"
              disabled={assistantLoading || !prompt.trim()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:cursor-wait disabled:opacity-60"
            >
              {assistantLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {assistantLoading ? "Thinking..." : "Ask YatraMate AI"}
            </button>}
          </form>

          <label className="mt-3 flex items-start gap-2 text-xs text-stone-700">
            <input
              type="checkbox"
              checked={includeTripContext}
              onChange={(event) => setIncludeTripContext(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-teal-700"
            />
            <span>
              Include trip details and saved preferences with this AI request
              <span className="mt-0.5 block text-[11px] text-stone-500">
                {targetTrip
                  ? "Shares destination, dates, budget, target-day stops, and preferences with Cloudflare for this answer."
                  : "No trip is selected. Checking this shares saved preferences."}
              </span>
            </span>
          </label>

          <p className="mt-2 text-[11px] leading-relaxed text-stone-500">
            Your question and up to four previous exchanges in this chat are
            sent to Cloudflare Workers AI. Trip and profile details are included
            only when selected above. Avoid contact, payment, or other private details.
            Cloudflare says standard inference content is not retained after
            processing or used to train models; read its{" "}
            <a
              href="https://developers.cloudflare.com/workers-ai/platform/data-usage/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-teal-700 hover:underline"
            >
              data-use details
            </a>
            . When a question triggers a live place or weather lookup, the
            destination is also sent to Geoapify or WeatherAPI.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void askAssistant(chip)}
                disabled={assistantLoading}
                className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-teal-300 hover:bg-teal-50/50 disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3 text-teal-700" />
                {chip}
              </button>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
