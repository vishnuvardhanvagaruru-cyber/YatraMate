import {
  addDaysToDateString,
  formatInr,
  formatLocalDate,
  getTodayDateString,
  parseLocalDate,
} from "@/lib/date";
import { calculatePlannedActivitiesCost } from "@/lib/trips";
import type { Trip } from "@/types/travel";

export interface InAppNotification {
  id: string;
  kind: "reminder" | "demo";
  title: string;
  body: string;
  actionLabel: string;
  actionHref: string;
}

export function buildInAppNotifications(options: {
  trips: Trip[];
  pendingLocalCount: number;
  syncMode: "cloud" | "demo";
}): InAppNotification[] {
  const items: InAppNotification[] = [];
  const todayStr = getTodayDateString();
  const todayDate = parseLocalDate(todayStr);

  if (options.syncMode === "cloud" && options.pendingLocalCount > 0) {
    items.push({
      id: `notif-pending-import-${options.pendingLocalCount}`,
      kind: "reminder",
      title: `${options.pendingLocalCount} local ${
        options.pendingLocalCount === 1 ? "trip" : "trips"
      } waiting to import`,
      body: "You created or kept demo trips in this browser. Review and import them safely in Saved Trips.",
      actionLabel: "Open Saved Trips",
      actionHref: "/trips",
    });
  }

  for (const trip of options.trips) {
    const startDate = parseLocalDate(trip.startDate);
    if (todayDate && startDate) {
      const diffDays = Math.round(
        (startDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (diffDays >= 0 && diffDays <= 21) {
        items.push({
          id: `notif-upcoming-${trip.id}-${trip.startDate}`,
          kind: "reminder",
          title:
            diffDays === 0
              ? `Trip starts today: ${trip.destination}`
              : `Upcoming trip in ${diffDays} ${diffDays === 1 ? "day" : "days"}: ${trip.destination}`,
          body: `Starts ${formatLocalDate(trip.startDate)} through ${formatLocalDate(
            addDaysToDateString(trip.startDate, Math.max(0, trip.days - 1))
          )}.`,
          actionLabel: "Review Itinerary",
          actionHref: `/planner?tripId=${encodeURIComponent(trip.id)}`,
        });
      }
    }

    const emptyDays = trip.itinerary.filter((d) => d.activities.length === 0);
    if (emptyDays.length > 0) {
      items.push({
        id: `notif-empty-days-${trip.id}-${emptyDays.length}`,
        kind: "reminder",
        title: `${trip.destination}: ${emptyDays.length} ${
          emptyDays.length === 1 ? "day has" : "days have"
        } no stops yet`,
        body: `Day ${emptyDays
          .map((d) => d.dayNumber)
          .join(", ")} still open — browse Explore or Travel Assistant to fill your plan.`,
        actionLabel: "Open Planner",
        actionHref: `/planner?tripId=${encodeURIComponent(trip.id)}`,
      });
    }

    const plannedCost = calculatePlannedActivitiesCost(trip);
    if (trip.budget > 0 && plannedCost > trip.budget) {
      items.push({
        id: `notif-budget-${trip.id}-${plannedCost}`,
        kind: "reminder",
        title: `Budget check for ${trip.destination}`,
        body: `Planned stop estimates (${formatInr(
          plannedCost
        )}) exceed target budget (${formatInr(trip.budget)}).`,
        actionLabel: "Open Budget Planner",
        actionHref: "/budget",
      });
    }
  }

  // Clearly labeled demo notices (no live weather alerts or real booking confirmations)
  items.push({
    id: "notif-demo-weather-check",
    kind: "demo",
    title: "Demo Reminder: Review Seasonal Packing Guide",
    body: "Sample demo notice only (not a live weather alert). Check official local forecasts before departure.",
    actionLabel: "View Weather Guide",
    actionHref: "/weather",
  });

  items.push({
    id: "notif-demo-safety-prep",
    kind: "demo",
    title: "Demo Reminder: Complete Your Safety Checklist",
    body: "Sample demo notice only. YatraMate is a planning tool and does not dispatch emergency help.",
    actionLabel: "Open Safety Info",
    actionHref: "/safety",
  });

  return items;
}
