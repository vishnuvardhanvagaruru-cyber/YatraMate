"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bot,
  CalendarPlus,
  Info,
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
import { formatInr } from "@/lib/date";
import { addPlaceToTripDay, isPlaceInDay } from "@/lib/trips";
import type { Place } from "@/types/travel";

interface ChatTurn {
  id: string;
  prompt: string;
  reply: AssistantReply;
}

const QUICK_PROMPTS = [
  "Suggest stops for this day",
  "Check my trip budget",
  "What should I pack for the season?",
  "Recommend temples & darshan timing tips",
  "Recommend local food stops",
];

export function AssistantView() {
  const { trips, travelPreferences: preferences, saveTrip } = useYatraMate();
  const [selectedTripId, setSelectedTripId] = useState("");
  const [selectedDay, setSelectedDay] = useState(1);
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busyPlaceId, setBusyPlaceId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "success" | "warning";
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

  const askAssistant = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const reply = generateLocalAssistantReply({
      prompt: trimmed,
      trip: targetTrip,
      dayNumber: effectiveDay,
      preferences,
    });

    setTurns((prev) => [
      { id: `turn-${Date.now()}`, prompt: trimmed, reply },
      ...prev,
    ]);
    setPrompt("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askAssistant(prompt);
  };

  const handleAddSuggestedPlace = async (place: Place) => {
    if (!targetTrip) {
      setStatusMessage({
        tone: "warning",
        text: "Create a trip first to add suggested places.",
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
      setStatusMessage({ tone: "warning", text: res.message });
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
                  Local Smart Planner · Free (No Paid AI API)
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Ask for day stops, budget checks, seasonal packing, temples, or
                food suggestions tailored to your saved preferences ({preferences.travelStyle} ·{" "}
                {preferences.budgetPreference} · {preferences.foodPreference}).{" "}
                <Link
                  href="/profile"
                  className="font-semibold text-teal-700 hover:underline"
                >
                  Edit preferences
                </Link>
              </p>
            </div>

            {targetTrip && (
              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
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
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-2.5 sm:flex-row">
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
                : "border-amber-200 bg-amber-50 text-amber-900"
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
            <p className="mt-1 text-xs text-stone-500">
              Runs 100% locally using your active trip data and YatraMate&apos;s
              free sample catalog—no external AI billing required.
            </p>
          </section>
        ) : (
          <div className="space-y-4">
            {turns.map((turn) => (
              <article
                key={turn.id}
                className="space-y-3 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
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

                {turn.reply.suggestedPlaces.length > 0 && (
                  <div className="border-t border-stone-100 pt-3">
                    <p className="text-xs font-bold text-stone-700">
                      Suggested Places
                    </p>
                    <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                      {turn.reply.suggestedPlaces.map((place) => {
                        const meta = CATEGORY_META[place.category];
                        const alreadyInDay = targetDayObj
                          ? isPlaceInDay(targetDayObj, place)
                          : false;

                        return (
                          <div
                            key={place.id}
                            className="flex items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50/70 p-3 text-xs"
                          >
                            <div className="min-w-0">
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                              <p className="mt-1 truncate font-bold text-stone-900">
                                {place.name}
                              </p>
                              <p className="text-[11px] text-stone-500">
                                Est.{" "}
                                {place.estimatedCostInr === 0
                                  ? "Free"
                                  : formatInr(place.estimatedCostInr)}
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={
                                !targetTrip ||
                                alreadyInDay ||
                                busyPlaceId === place.id
                              }
                              onClick={() => void handleAddSuggestedPlace(place)}
                              className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold ${
                                !targetTrip || alreadyInDay
                                  ? "cursor-not-allowed bg-stone-100 text-stone-600 ring-1 ring-stone-200"
                                  : "bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60"
                              }`}
                            >
                              <CalendarPlus className="h-3.5 w-3.5" />
                              {alreadyInDay
                                ? `In Day ${effectiveDay}`
                                : busyPlaceId === place.id
                                ? "Adding..."
                                : `Day ${effectiveDay}`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
