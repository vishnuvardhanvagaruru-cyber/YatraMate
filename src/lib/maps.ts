import type { Coordinates, ItineraryActivity } from "@/types/travel";

export interface DirectionsLaunchResult {
  usedCurrentLocation: boolean;
  message: string;
}

/**
 * Prompts browser geolocation ONLY when invoked from a user tap/click handler.
 */
export async function requestCurrentPositionOnTap(): Promise<Coordinates | null> {
  if (typeof window === "undefined" || !("geolocation" in navigator)) {
    return null;
  }

  try {
    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 6000,
        maximumAge: 60000,
      });
    });
    return {
      lat: position.coords.latitude,
      lng: position.coords.longitude,
    };
  } catch {
    return null;
  }
}

export function buildGoogleMapsDirectionsUrl(options: {
  placeName: string;
  destination: string;
  address?: string;
  coordinates?: Coordinates;
  origin?: Coordinates;
}): string {
  const destinationQuery = options.coordinates
    ? `${options.coordinates.lat},${options.coordinates.lng}`
    : [options.placeName, options.address, options.destination]
        .filter(Boolean)
        .join(", ");

  const params = new URLSearchParams({
    api: "1",
    destination: destinationQuery,
  });

  if (options.origin) {
    params.set("origin", `${options.origin.lat},${options.origin.lng}`);
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildGoogleMapsMultiStopUrl(options: {
  stops: ItineraryActivity[];
  destination: string;
  origin?: Coordinates | null;
}): string | null {
  if (options.stops.length === 0) return null;

  const toQuery = (act: ItineraryActivity) =>
    act.coordinates
      ? `${act.coordinates.lat},${act.coordinates.lng}`
      : [act.title, act.address, options.destination].filter(Boolean).join(", ");

  const lastStop = options.stops[options.stops.length - 1];
  const waypoints = options.stops.slice(0, -1).map(toQuery);

  const params = new URLSearchParams({
    api: "1",
    destination: toQuery(lastStop),
  });

  if (options.origin) {
    params.set("origin", `${options.origin.lat},${options.origin.lng}`);
  }
  if (waypoints.length > 0) {
    params.set("waypoints", waypoints.join("|"));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildOsmEmbedUrl(coords: Coordinates): string {
  const delta = 0.015;
  const left = (coords.lng - delta).toFixed(5);
  const bottom = (coords.lat - delta).toFixed(5);
  const right = (coords.lng + delta).toFixed(5);
  const top = (coords.lat + delta).toFixed(5);

  const bbox = `${left},${bottom},${right},${top}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    bbox
  )}&layer=mapnik&marker=${coords.lat},${coords.lng}`;
}

/**
 * Requests browser geolocation ONLY when called from a user tap on a Directions button,
 * then opens Google Maps directions in a new tab (falling back cleanly if denied).
 */
export async function openDirectionsWithPermission(options: {
  placeName: string;
  destination: string;
  address?: string;
  coordinates?: Coordinates;
}): Promise<DirectionsLaunchResult> {
  if (typeof window === "undefined") {
    return {
      usedCurrentLocation: false,
      message: "Directions can only be opened in a browser.",
    };
  }

  const origin = await requestCurrentPositionOnTap();
  const message = origin
    ? "Opened Google Maps directions from your current location."
    : "Opened Google Maps directions (location access skipped or unavailable).";

  const url = buildGoogleMapsDirectionsUrl({
    ...options,
    origin: origin ?? undefined,
  });

  window.open(url, "_blank", "noopener,noreferrer");

  return {
    usedCurrentLocation: Boolean(origin),
    message,
  };
}

export async function openMultiStopRouteWithPermission(options: {
  stops: ItineraryActivity[];
  destination: string;
}): Promise<DirectionsLaunchResult> {
  if (typeof window === "undefined") {
    return {
      usedCurrentLocation: false,
      message: "Route directions can only be opened in a browser.",
    };
  }
  if (options.stops.length === 0) {
    return {
      usedCurrentLocation: false,
      message: "Add at least one stop to this day to launch route directions.",
    };
  }

  const origin = await requestCurrentPositionOnTap();
  const url = buildGoogleMapsMultiStopUrl({
    stops: options.stops,
    destination: options.destination,
    origin,
  });

  if (url) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return {
    usedCurrentLocation: Boolean(origin),
    message: origin
      ? "Opened multi-stop Google Maps route starting from your current location."
      : "Opened multi-stop Google Maps route (location access skipped or unavailable).",
  };
}
