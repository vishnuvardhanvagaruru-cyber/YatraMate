import {
  DEMO_SEASONAL_WEATHER,
  DEMO_TEMPLE_GUIDES,
  MOCK_PLACES,
} from "@/data/mockData";
import { formatInr, formatLocalDate } from "@/lib/date";
import { calculatePlannedActivitiesCost } from "@/lib/trips";
import type { Place, Trip } from "@/types/travel";

export interface AssistantReply {
  summary: string;
  bullets: string[];
  suggestedPlaces: Place[];
}

export function generateLocalAssistantReply(options: {
  prompt: string;
  trip: Trip | null;
  dayNumber: number;
}): AssistantReply {
  const q = options.prompt.trim().toLowerCase();
  const trip = options.trip;
  const destinationCity = trip
    ? trip.destination.split(",")[0].trim().toLowerCase()
    : "";

  const matchingPlaces = destinationCity
    ? MOCK_PLACES.filter((p) =>
        p.destination.toLowerCase().includes(destinationCity)
      )
    : MOCK_PLACES.slice(0, 4);

  const weatherMatch = destinationCity
    ? DEMO_SEASONAL_WEATHER.find((w) =>
        w.destination.toLowerCase().includes(destinationCity)
      )
    : undefined;

  // Budget inquiry
  if (q.includes("budget") || q.includes("cost") || q.includes("spend") || q.includes("money")) {
    if (!trip) {
      return {
        summary:
          "No active trip is selected yet. Create a trip in Trip Planner to get a tailored budget check.",
        bullets: [
          "Tip: Set a realistic total budget and add catalog stops to auto-calculate estimated activity costs.",
        ],
        suggestedPlaces: [],
      };
    }

    const plannedCost = calculatePlannedActivitiesCost(trip);
    const remaining = trip.budget - plannedCost;
    const perDay = trip.budget / Math.max(1, trip.days);
    const perPerson = trip.budget / Math.max(1, trip.travelers);

    return {
      summary: `Budget snapshot for ${trip.destination} (${trip.days} days, ${trip.travelers} travelers):`,
      bullets: [
        `Target budget: ${formatInr(trip.budget)} (${formatInr(perDay)}/day · ${formatInr(perPerson)}/traveler).`,
        `Current planned itinerary stops total ${formatInr(plannedCost)}.`,
        remaining >= 0
          ? `Remaining buffer for stays, intercity transit, and meals: ${formatInr(remaining)}.`
          : `Planned stops exceed target budget by ${formatInr(Math.abs(remaining))}. Consider trimming paid stops or adjusting budget in Budget Planner.`,
      ],
      suggestedPlaces: matchingPlaces.filter((p) => p.estimatedCostInr === 0).slice(0, 3),
    };
  }

  // Weather / packing inquiry
  if (
    q.includes("pack") ||
    q.includes("weather") ||
    q.includes("season") ||
    q.includes("cloth")
  ) {
    if (weatherMatch) {
      return {
        summary: `Seasonal packing guide for ${weatherMatch.destination} (Demo Reference — Best: ${weatherMatch.bestSeason}):`,
        bullets: [
          `Sample outlook: ${weatherMatch.avgTempRangeC} · ${weatherMatch.rainOutlook}.`,
          ...weatherMatch.packingTips,
          "Reminder: Always verify live local forecasts a few days before departure.",
        ],
        suggestedPlaces: [],
      };
    }
    return {
      summary: "General packing checklist for your upcoming trip:",
      bullets: [
        "Comfortable walking shoes, breathable daytime layers, and one warm evening layer.",
        "Photo ID + offline copies of stay details, power bank, and refillable water bottle.",
        "Check an official local weather forecast closer to your start date.",
      ],
      suggestedPlaces: [],
    };
  }

  // Temple / darshan inquiry
  if (q.includes("temple") || q.includes("darshan") || q.includes("aarti")) {
    const temples = matchingPlaces.filter((p) => p.category === "temple");
    const templeNotes = DEMO_TEMPLE_GUIDES.filter((t) =>
      destinationCity ? t.destination.toLowerCase().includes(destinationCity) : true
    ).slice(0, 2);

    return {
      summary: trip
        ? `Temple & darshan planning tips for ${trip.destination} (Sample reference only — confirm timings locally):`
        : "Temple & darshan planning reminders (Sample reference only):",
      bullets: [
        ...templeNotes.map(
          (t) => `${t.name}: ${t.sampleAartiTimes} · ${t.dressCode}`
        ),
        "Arrive 30–45 minutes early for evening aarti and keep small cash for footwear/locker counters.",
      ],
      suggestedPlaces: temples.length > 0 ? temples : MOCK_PLACES.filter((p) => p.category === "temple").slice(0, 3),
    };
  }

  // Food / dining inquiry
  if (q.includes("food") || q.includes("eat") || q.includes("dining") || q.includes("meal")) {
    const foods = matchingPlaces.filter((p) => p.category === "food");
    return {
      summary: trip
        ? `Food & dining suggestions for ${trip.destination}:`
        : "Popular local food stops in our sample catalog:",
      bullets: [
        "Carry sealed drinking water and prefer busy spots with freshly prepared food.",
        "Add a lunch or evening snack stop to your selected day using the buttons below.",
      ],
      suggestedPlaces: foods.length > 0 ? foods : MOCK_PLACES.filter((p) => p.category === "food").slice(0, 3),
    };
  }

  // Default: Day itinerary suggestions
  const dayObj = trip?.itinerary.find((d) => d.dayNumber === options.dayNumber);
  const existingIds = new Set(
    (dayObj?.activities ?? []).map((a) => a.placeId).filter(Boolean)
  );
  const freshSuggestions = matchingPlaces
    .filter((p) => !existingIds.has(p.id))
    .slice(0, 4);

  return {
    summary: trip
      ? `Smart Day ${options.dayNumber} suggestions for ${trip.destination} (starting ${formatLocalDate(trip.startDate)}):`
      : "Suggested highlights from the YatraMate catalog:",
    bullets: [
      dayObj && dayObj.activities.length > 0
        ? `Day ${options.dayNumber} currently has ${dayObj.activities.length} planned stop(s). Pair morning heritage/temples with a nearby afternoon food or bazaar stop.`
        : `Day ${options.dayNumber} is open — start with a morning attraction or temple, add a midday meal stop, and wrap up with a bazaar or evening view.`,
      weatherMatch
        ? `Best visiting window: ${weatherMatch.bestSeason} (${weatherMatch.avgTempRangeC} sample).`
        : "Use Route Map after adding stops to preview your stop order.",
    ],
    suggestedPlaces:
      freshSuggestions.length > 0 ? freshSuggestions : matchingPlaces.slice(0, 3),
  };
}
