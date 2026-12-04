import { getTodayDateString } from "@/lib/date";
import type { ItineraryActivity, ItineraryDay, Place, Trip } from "@/types/travel";

export function createEmptyDay(dayNumber: number): ItineraryDay {
  return {
    dayNumber,
    title: `Day ${dayNumber} Plan`,
    notes: "",
    activities: [],
  };
}

export function resizeItineraryDays(
  current: ItineraryDay[],
  targetDays: number
): ItineraryDay[] {
  const safeDays = Math.max(1, Math.min(30, Math.floor(targetDays || 1)));
  const next: ItineraryDay[] = [];

  for (let i = 1; i <= safeDays; i += 1) {
    const existing = current.find((day) => day.dayNumber === i);
    if (existing) {
      next.push(existing);
    } else {
      next.push(createEmptyDay(i));
    }
  }

  return next;
}

export function createNewDraftTrip(destination = "", defaultTravelers = 2): Trip {
  const safeTravelers = Math.max(1, Math.min(20, Math.floor(defaultTravelers || 2)));
  return {
    id: `trip-${Date.now()}`,
    destination,
    startDate: getTodayDateString(),
    days: 3,
    travelers: safeTravelers,
    budget: 15000,
    itinerary: resizeItineraryDays([], 3),
    version: 1,
    isSaved: false,
    updatedAt: new Date().toISOString(),
  };
}

export function isPlaceInDay(day: ItineraryDay, place: Pick<Place, "id" | "name">): boolean {
  const normalizedTargetName = place.name.trim().toLowerCase();
  return day.activities.some(
    (act) =>
      (act.placeId && act.placeId === place.id) ||
      act.title.trim().toLowerCase() === normalizedTargetName
  );
}

export function addPlaceToTripDay(
  trip: Trip,
  dayNumber: number,
  place: Place
): { trip: Trip; added: boolean; message: string } {
  const targetDay = trip.itinerary.find((d) => d.dayNumber === dayNumber);
  if (!targetDay) {
    return {
      trip,
      added: false,
      message: `Day ${dayNumber} was not found in this trip.`,
    };
  }

  if (isPlaceInDay(targetDay, place)) {
    return {
      trip,
      added: false,
      message: `"${place.name}" is already in Day ${dayNumber}. Duplicates are prevented.`,
    };
  }

  const newActivity: ItineraryActivity = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    placeId: place.id,
    title: place.name,
    category: place.category,
    timeSlot: targetDay.activities.length === 0 ? "09:30" : "14:00",
    notes: place.description,
    estimatedCostInr: place.estimatedCostInr,
    address: place.address,
    coordinates: place.coordinates,
  };

  const updatedItinerary = trip.itinerary.map((day) =>
    day.dayNumber === dayNumber
      ? { ...day, activities: [...day.activities, newActivity] }
      : day
  );

  return {
    trip: {
      ...trip,
      itinerary: updatedItinerary,
      updatedAt: new Date().toISOString(),
    },
    added: true,
    message: `Added "${place.name}" to Day ${dayNumber}.`,
  };
}

export function calculatePlannedActivitiesCost(trip: Trip): number {
  return trip.itinerary.reduce(
    (sum, day) =>
      sum +
      day.activities.reduce(
        (daySum, act) => daySum + (Number.isFinite(act.estimatedCostInr) ? act.estimatedCostInr : 0),
        0
      ),
    0
  );
}

export function countPlannedActivities(trip: Trip): number {
  return trip.itinerary.reduce((sum, day) => sum + day.activities.length, 0);
}
