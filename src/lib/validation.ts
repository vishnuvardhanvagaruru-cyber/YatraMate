import { parseLocalDate } from "@/lib/date";
import { resizeItineraryDays } from "@/lib/trips";
import type {
  Coordinates,
  ItineraryActivity,
  ItineraryDay,
  PlaceCategory,
  Trip,
} from "@/types/travel";

const VALID_CATEGORIES = new Set<PlaceCategory>([
  "attraction",
  "food",
  "hotel",
  "temple",
  "transport",
  "shopping",
]);

const TIME_PATTERN = /^\d{2}:\d{2}$/;

export interface TripValidationResult {
  valid: boolean;
  errors: string[];
  normalizedTrip?: Trip;
}

function normalizeCoordinates(coords?: Coordinates): Coordinates | undefined {
  if (!coords) return undefined;
  const lat = Number(coords.lat);
  const lng = Number(coords.lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return undefined;
  }
  return { lat, lng };
}

/**
 * Validates and normalizes trip fields, days, and activities before local or cloud save.
 * Ensures itinerary array length matches `days`, custom activities store `placeId: null`,
 * and no duplicate places or titles exist within the same day.
 */
export function validateAndNormalizeTrip(trip: Trip): TripValidationResult {
  const errors: string[] = [];

  const destination = trip.destination.trim();
  if (!destination) {
    errors.push("Destination is required.");
  }

  if (!parseLocalDate(trip.startDate)) {
    errors.push("Start date must be a valid YYYY-MM-DD calendar date.");
  }

  const days = Math.floor(Number(trip.days));
  if (!Number.isFinite(days) || days < 1 || days > 30) {
    errors.push("Number of days must be between 1 and 30.");
  }

  const travelers = Math.floor(Number(trip.travelers));
  if (!Number.isFinite(travelers) || travelers < 1 || travelers > 20) {
    errors.push("Travelers must be between 1 and 20.");
  }

  const budget = Number(trip.budget);
  if (!Number.isFinite(budget) || budget < 0) {
    errors.push("Budget must be 0 or greater.");
  }

  const safeDays = Number.isFinite(days) ? Math.max(1, Math.min(30, days)) : 1;
  const resized = resizeItineraryDays(
    Array.isArray(trip.itinerary) ? trip.itinerary : [],
    safeDays
  );

  const normalizedItinerary: ItineraryDay[] = resized.map((day, idx) => {
    const dayNumber = idx + 1;
    const seenPlaceIds = new Set<string>();
    const seenTitles = new Set<string>();
    const normalizedActivities: ItineraryActivity[] = [];

    const rawActivities = Array.isArray(day.activities) ? day.activities : [];
    for (const act of rawActivities) {
      const title = (act.title ?? "").trim();
      if (!title) {
        errors.push(`Day ${dayNumber} has a stop with an empty title.`);
        continue;
      }

      const rawPlaceId =
        typeof act.placeId === "string" ? act.placeId.trim() : "";
      const placeId = rawPlaceId.length > 0 ? rawPlaceId : null;

      const normalizedTitle = title.toLowerCase();
      if (placeId && seenPlaceIds.has(placeId)) {
        errors.push(
          `Day ${dayNumber} contains a duplicate place ("${title}").`
        );
        continue;
      }
      if (seenTitles.has(normalizedTitle)) {
        errors.push(
          `Day ${dayNumber} contains a duplicate stop ("${title}").`
        );
        continue;
      }
      if (placeId) {
        seenPlaceIds.add(placeId);
      }
      seenTitles.add(normalizedTitle);

      const category: PlaceCategory = VALID_CATEGORIES.has(act.category)
        ? act.category
        : "attraction";

      const timeSlot = TIME_PATTERN.test(act.timeSlot ?? "")
        ? act.timeSlot
        : "10:00";

      const cost = Number(act.estimatedCostInr);
      if (!Number.isFinite(cost) || cost < 0) {
        errors.push(
          `Day ${dayNumber} stop "${title}" has an invalid cost estimate.`
        );
      }

      normalizedActivities.push({
        id: (act.id ?? "").trim() || `act-${dayNumber}-${normalizedActivities.length + 1}`,
        placeId,
        title,
        category,
        timeSlot,
        notes: (act.notes ?? "").trim(),
        estimatedCostInr: Number.isFinite(cost) ? Math.max(0, cost) : 0,
        address: act.address?.trim() || undefined,
        coordinates: normalizeCoordinates(act.coordinates),
      });
    }

    return {
      dayNumber,
      title: (day.title ?? "").trim() || `Day ${dayNumber} Plan`,
      notes: (day.notes ?? "").trim(),
      activities: normalizedActivities,
    };
  });

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    normalizedTrip: {
      ...trip,
      destination,
      days: safeDays,
      travelers,
      budget: Math.round(budget * 100) / 100,
      version: Math.max(1, Math.floor(Number(trip.version) || 1)),
      itinerary: normalizedItinerary,
    },
  };
}
