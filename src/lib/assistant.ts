import { formatInr, formatLocalDate } from "@/lib/date";
import { GENERAL_PACKING_ITEMS } from "@/lib/packing";
import { calculatePlannedActivitiesCost } from "@/lib/trips";
import type {
  LocalTravelPreferences,
  PlaceCategory,
  Trip,
} from "@/types/travel";

export interface AssistantPlaceSearchRequest {
  category: PlaceCategory | "all";
  label: string;
}

export interface AssistantReply {
  summary: string;
  bullets: string[];
  placeSearchRequest: AssistantPlaceSearchRequest | null;
  weatherCheckRequested?: boolean;
}

function inferCategoryFromQueryAndPrefs(
  q: string,
  prefs?: LocalTravelPreferences
): AssistantPlaceSearchRequest {
  if (q.includes("hotel") || q.includes("stay") || q.includes("lodg")) {
    return { category: "hotel", label: "Live Hotels & Stays" };
  }
  if (q.includes("shop") || q.includes("market") || q.includes("bazaar")) {
    return { category: "shopping", label: "Live Markets & Shops" };
  }
  if (
    q.includes("transport") ||
    q.includes("station") ||
    q.includes("transit")
  ) {
    return { category: "transport", label: "Live Transport Hubs" };
  }
  if (q.includes("attraction") || q.includes("fort") || q.includes("sight")) {
    return { category: "attraction", label: "Live Attractions" };
  }

  const interests = prefs?.interests ?? [];
  if (interests.length === 1) {
    if (interests[0] === "Temples & Culture") {
      return { category: "temple", label: "Live Temples & Shrines" };
    }
    if (interests[0] === "Local Food") {
      return { category: "food", label: "Live Food & Cafes" };
    }
    if (interests[0] === "Markets & Crafts") {
      return { category: "shopping", label: "Live Markets & Shops" };
    }
    if (interests[0] === "Heritage & Forts") {
      return { category: "attraction", label: "Live Attractions" };
    }
  }

  return { category: "all", label: "Live Places (All Categories)" };
}

export function generateLocalAssistantReply(options: {
  prompt: string;
  trip: Trip | null;
  dayNumber: number;
  preferences?: LocalTravelPreferences;
}): AssistantReply {
  const q = options.prompt.trim().toLowerCase();
  const trip = options.trip;
  const prefs = options.preferences;

  const styleTargetCount =
    prefs?.travelStyle === "Relaxed"
      ? 2
      : prefs?.travelStyle === "Packed"
      ? 4
      : 3;

  // Budget inquiry (pure rule-based calculation on user's trip data)
  if (
    q.includes("budget") ||
    q.includes("cost") ||
    q.includes("spend") ||
    q.includes("money")
  ) {
    if (!trip) {
      return {
        summary:
          "No active trip is selected yet. Create a trip in Trip Planner to get a tailored budget check.",
        bullets: [
          "Set a total budget, trip length, and traveler count in Trip Planner to calculate per-day and per-person targets.",
          "YatraMate tracks only the activity costs and expenses you record—verify official ticket fees and fares directly with operators.",
        ],
        placeSearchRequest: null,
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
        `Current planned itinerary stops total ${formatInr(plannedCost)} based on estimates saved in your trip.`,
        prefs
          ? `Saved preference: ${prefs.budgetPreference} tier (${
              prefs.budgetPreference === "Budget"
                ? "prioritize public walks, heritage precincts, and locally verified low-cost stops"
                : "keep a buffer for local transit, entry tickets, and meals"
            }).`
          : "Set your budget preference in Profile to tailor planning notes.",
        remaining >= 0
          ? `Remaining budget headroom for stays, transit, meals, and unpriced stops: ${formatInr(remaining)}.`
          : `Planned stop estimates exceed target budget by ${formatInr(Math.abs(remaining))}. Review expenses in Budget Planner or trim optional stops.`,
        "Entry fees, transport fares, and availability are not fetched live here—verify prices on official attraction or booking portals.",
      ],
      placeSearchRequest: null,
    };
  }

  // Weather / packing inquiry (general checklist + WeatherAPI check when in 3-day range)
  if (
    q.includes("pack") ||
    q.includes("weather") ||
    q.includes("season") ||
    q.includes("cloth")
  ) {
    return {
      summary: trip
        ? `General packing checklist for ${trip.destination}:`
        : "General travel packing checklist:",
      bullets: [
        ...GENERAL_PACKING_ITEMS,
        "WeatherAPI's free plan covers only a short 3-day forecast window. If your trip dates fall beyond that range, rely on this general checklist and re-check /weather 1–3 days before departure.",
      ],
      placeSearchRequest: null,
      weatherCheckRequested: true,
    };
  }

  // Temple / darshan inquiry (never invent timings/aarti hours; query live Geoapify temples)
  if (q.includes("temple") || q.includes("darshan") || q.includes("aarti")) {
    return {
      summary: trip
        ? `Temple & darshan planning guidance for ${trip.destination}:`
        : "Temple & darshan planning guidance:",
      bullets: [
        "Live darshan timings, aarti schedules, ticket rules, and queue availability are not stored in YatraMate—verify directly via the temple trust's official website, state tourism portal, or on-site notice board.",
        "Dress modestly (covering shoulders and knees at most shrines) and carry small change or an organizer bag for footwear/mobile locker counters where phones are restricted.",
        "OpenStreetMap entries fetched below provide mapped locations only; opening hours may say \"Not available\" when unmapped.",
      ],
      placeSearchRequest: {
        category: "temple",
        label: "Live Temples & Shrines (Geoapify / OpenStreetMap)",
      },
    };
  }

  // Food / dining inquiry (never show sample restaurants; query live Geoapify food places)
  if (
    q.includes("food") ||
    q.includes("eat") ||
    q.includes("dining") ||
    q.includes("meal")
  ) {
    return {
      summary: trip
        ? `Food & dining guidance for ${trip.destination}${
            prefs ? ` (${prefs.foodPreference})` : ""
          }:`
        : "Food & dining planning guidance:",
      bullets: [
        prefs && prefs.foodPreference !== "No Preference"
          ? `Your saved preference is ${prefs.foodPreference}. Because OpenStreetMap entries frequently omit full menus or dietary tags, confirm vegetarian/vegan preparation and hours directly at the venue.`
          : "Prefer busy spots with freshly prepared food, carry sealed drinking water, and confirm hours and prices locally.",
        "Menu prices, hygiene ratings, and table availability are not provided—check directly with the restaurant or cafe.",
      ],
      placeSearchRequest: {
        category: "food",
        label: "Live Food & Cafes (Geoapify / OpenStreetMap)",
      },
    };
  }

  // Default: Day itinerary pacing guidance + live Geoapify place search
  const dayObj = trip?.itinerary.find((d) => d.dayNumber === options.dayNumber);
  const existingStopsCount = dayObj?.activities.length ?? 0;
  const asksForPlaces = /\b(places?|visits?|visiting|stops?|sightseeing|itinerar(?:y|ies)|attractions?|sights?|forts?|hotels?|stays?|markets?|transport)\b/.test(q);
  const searchRequest = asksForPlaces ? inferCategoryFromQueryAndPrefs(q, prefs) : null;

  return {
    summary: trip
      ? `Day ${options.dayNumber} itinerary guidance for ${trip.destination} (starting ${formatLocalDate(trip.startDate)}):`
      : "Rule-based itinerary pacing guidance:",
    bullets: [
      prefs
        ? `Your saved pace is ${prefs.travelStyle} (aim for ~${styleTargetCount} stops/day) with a ${prefs.budgetPreference} budget preference${
            prefs.interests.length > 0
              ? ` and interests in ${prefs.interests.join(", ")}`
              : ""
          }.`
        : "Set Travel Preferences in Profile to tailor pacing and category suggestions.",
      trip
        ? existingStopsCount > 0
          ? `Day ${options.dayNumber} currently has ${existingStopsCount} planned stop(s): ${dayObj?.activities
              .slice(0, 3)
              .map((a) => a.title)
              .join(", ")}${existingStopsCount > 3 ? ", ..." : ""}.`
          : `Day ${options.dayNumber} has no planned stops yet—pair morning sightseeing with a midday meal and an unhurried evening walk.`
        : "Create or select a Context Trip to fetch live Geoapify places for that destination and add stops directly to your itinerary.",
      "Check /weather for a live 3-day WeatherAPI forecast before locking outdoor stops.",
    ],
    placeSearchRequest: searchRequest,
  };
}
