import type { Place, PlaceCategory } from "@/types/travel";

const OSM_USER_AGENT = "YatraMate-v2/0.1 (local-travel-planner)";
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const NOMINATIM_MIN_INTERVAL_MS = 1100;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

export type OsmErrorKind =
  | "rate_limit"
  | "timeout"
  | "http"
  | "network"
  | "parse"
  | "invalid_result";

export class OsmServiceError extends Error {
  readonly kind: OsmErrorKind;
  readonly statusCode: number;
  readonly upstreamStatus?: number;

  constructor(
    kind: OsmErrorKind,
    statusCode: number,
    message: string,
    upstreamStatus?: number
  ) {
    super(message);
    this.name = "OsmServiceError";
    this.kind = kind;
    this.statusCode = statusCode;
    this.upstreamStatus = upstreamStatus;
  }
}

export interface GeocodeResult {
  displayName: string;
  lat: number;
  lng: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
let lastNominatimCallAt = 0;
let nominatimQueue: Promise<void> = Promise.resolve();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = cache.keys().next().value;
    if (firstKey) {
      cache.delete(firstKey);
    }
  }
  cache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value,
  });
}

async function scheduleNominatim<T>(fn: () => Promise<T>): Promise<T> {
  const run = nominatimQueue.then(async () => {
    const now = Date.now();
    const waitMs = Math.max(0, NOMINATIM_MIN_INTERVAL_MS - (now - lastNominatimCallAt));
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    lastNominatimCallAt = Date.now();
    return fn();
  });

  nominatimQueue = run.then(
    () => undefined,
    () => undefined
  );

  return run;
}

interface NominatimItem {
  display_name?: string;
  lat?: string;
  lon?: string;
}

function isTimeoutError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === "TimeoutError" || err.name === "AbortError")
  );
}

async function requestNominatimOnce(
  queryText: string
): Promise<GeocodeResult | null> {
  return scheduleNominatim(async () => {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(
      queryText
    )}`;

    let res: Response;
    try {
      res = await fetch(url, {
        headers: {
          "User-Agent": OSM_USER_AGENT,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
    } catch (err) {
      if (isTimeoutError(err)) {
        throw new OsmServiceError(
          "timeout",
          504,
          "OpenStreetMap Nominatim timed out before returning a response."
        );
      }
      throw new OsmServiceError(
        "network",
        503,
        "Could not reach OpenStreetMap Nominatim. Check your network connection or try again shortly."
      );
    }

    if (!res.ok) {
      if (res.status === 429) {
        throw new OsmServiceError(
          "rate_limit",
          429,
          "OpenStreetMap Nominatim rate limit reached. Please wait a moment and try again.",
          429
        );
      }
      throw new OsmServiceError(
        "http",
        502,
        `OpenStreetMap Nominatim returned HTTP ${res.status}.`,
        res.status
      );
    }

    let data: unknown;
    try {
      data = await res.json();
    } catch {
      throw new OsmServiceError(
        "parse",
        502,
        "Failed to parse JSON response from OpenStreetMap Nominatim."
      );
    }

    if (!Array.isArray(data)) {
      throw new OsmServiceError(
        "parse",
        502,
        "Unexpected response format from OpenStreetMap Nominatim."
      );
    }

    if (data.length === 0) {
      return null;
    }

    const first = data[0] as NominatimItem | undefined;
    if (!first || typeof first.lat !== "string" || typeof first.lon !== "string") {
      throw new OsmServiceError(
        "invalid_result",
        502,
        "OpenStreetMap Nominatim returned an entry without coordinates."
      );
    }

    const lat = Number.parseFloat(first.lat);
    const lng = Number.parseFloat(first.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new OsmServiceError(
        "invalid_result",
        502,
        "OpenStreetMap Nominatim returned non-numeric coordinates."
      );
    }

    return {
      displayName: first.display_name ?? queryText,
      lat,
      lng,
    };
  });
}

function buildTransliterationFallback(queryText: string): string | null {
  const commaIdx = queryText.indexOf(",");
  const head = commaIdx >= 0 ? queryText.slice(0, commaIdx) : queryText;
  const tail = commaIdx >= 0 ? queryText.slice(commaIdx) : "";
  if (!/sh/i.test(head)) return null;

  const alt = `${head.replace(/sh/gi, "s")}${tail}`.trim();
  if (!alt || alt.toLowerCase() === queryText.toLowerCase()) {
    return null;
  }
  return alt;
}

export async function geocodeQueryWithOsm(
  query: string
): Promise<GeocodeResult | null> {
  const trimmed = query.trim();
  const normalized = trimmed.toLowerCase();
  if (normalized.length < 2) return null;

  const cacheKey = `geo:${normalized}`;
  const cached = getCached<GeocodeResult | null>(cacheKey);
  if (cached !== null) {
    return cached;
  }

  const primary = await requestNominatimOnce(trimmed);
  if (primary) {
    setCached(cacheKey, primary);
    return primary;
  }

  // Only when Nominatim cleanly returned [] (no match), check sh->s Romanization
  // on the place name (e.g. Dashashwamedh -> Dasaswamedh in OSM India).
  const altQuery = buildTransliterationFallback(trimmed);
  if (altQuery) {
    const altCacheKey = `geo:${altQuery.toLowerCase()}`;
    const altCached = getCached<GeocodeResult | null>(altCacheKey);
    if (altCached !== null) {
      setCached(cacheKey, altCached);
      return altCached;
    }

    const altResult = await requestNominatimOnce(altQuery);
    if (altResult) {
      setCached(altCacheKey, altResult);
      setCached(cacheKey, altResult);
      return altResult;
    }
  }

  return null;
}

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function buildOverpassBbox(lat: number, lng: number, halfSpanDeg = 0.016): string {
  const south = Math.max(-90, lat - halfSpanDeg).toFixed(4);
  const north = Math.min(90, lat + halfSpanDeg).toFixed(4);
  const west = Math.max(-180, lng - halfSpanDeg).toFixed(4);
  const east = Math.min(180, lng + halfSpanDeg).toFixed(4);
  return `${south},${west},${north},${east}`;
}

function buildOverpassFilter(
  category: PlaceCategory | "all",
  lat: number,
  lng: number
): string {
  const bbox = buildOverpassBbox(lat, lng);

  switch (category) {
    case "attraction":
      return `node(${bbox})["tourism"="attraction"];`;
    case "food":
      return `node(${bbox})["amenity"="restaurant"];`;
    case "hotel":
      return `node(${bbox})["tourism"="hotel"];`;
    case "temple":
      return `node(${bbox})["amenity"="place_of_worship"];`;
    case "transport":
      return `
        node(${bbox})["railway"="station"];
        node(${bbox})["amenity"="bus_station"];
      `;
    case "shopping":
      return `node(${bbox})["shop"="mall"];node(${bbox})["amenity"="marketplace"];`;
    case "all":
    default:
      return `
        node(${bbox})["tourism"="attraction"];
        node(${bbox})["amenity"="restaurant"];
        node(${bbox})["amenity"="place_of_worship"];
      `;
  }
}

function inferCategory(tags: Record<string, string>): PlaceCategory {
  if (tags.amenity === "place_of_worship") return "temple";
  if (
    tags.amenity &&
    ["restaurant", "cafe", "fast_food", "food_court"].includes(tags.amenity)
  ) {
    return "food";
  }
  if (
    tags.tourism &&
    ["hotel", "guest_house", "hostel", "motel"].includes(tags.tourism)
  ) {
    return "hotel";
  }
  if (
    tags.railway === "station" ||
    tags.aeroway === "aerodrome" ||
    tags.amenity === "bus_station" ||
    tags.amenity === "ferry_terminal"
  ) {
    return "transport";
  }
  if (tags.shop || tags.amenity === "marketplace") {
    return "shopping";
  }
  return "attraction";
}

function buildAddress(tags: Record<string, string>, fallbackCity: string): string {
  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"],
    tags["addr:city"] ?? fallbackCity,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : fallbackCity;
}

export async function searchPlacesWithOsm(
  city: string,
  category: PlaceCategory | "all"
): Promise<{
  cityDisplayName: string;
  places: Place[];
  cached: boolean;
  retrievedAt: string;
}> {
  const normalizedCity = city.trim().toLowerCase();
  const cacheKey = `places:${normalizedCity}:${category}`;
  const cached = getCached<{
    cityDisplayName: string;
    places: Place[];
    retrievedAt: string;
  }>(cacheKey);
  if (cached) {
    return {
      ...cached,
      cached: true,
    };
  }

  const geo = await geocodeQueryWithOsm(city);
  if (!geo) {
    throw new Error(`Could not locate "${city.trim()}" via OpenStreetMap.`);
  }

  const filterBlock = buildOverpassFilter(category, geo.lat, geo.lng);
  const maxRaw = category === "all" ? 30 : 24;
  const maxPlaces = category === "all" ? 24 : 18;
  const overpassQuery = `[out:json][timeout:18];(${filterBlock});out ${maxRaw};`;

  const overpassEndpoints = [
    { url: "https://overpass-api.de/api/interpreter", timeoutMs: 8500 },
    { url: "https://maps.mail.ru/osm/tools/overpass/api/interpreter", timeoutMs: 22000 },
  ];

  let payload: { elements?: OverpassElement[]; remark?: string } | null = null;
  let lastError: OsmServiceError | null = null;

  for (const endpoint of overpassEndpoints) {
    try {
      const candidate = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "User-Agent": OSM_USER_AGENT,
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          Accept: "application/json",
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
        signal: AbortSignal.timeout(endpoint.timeoutMs),
        cache: "no-store",
      });

      if (!candidate.ok) {
        if (candidate.status === 429) {
          lastError = new OsmServiceError(
            "rate_limit",
            429,
            "OpenStreetMap Overpass rate limit reached. Please try again in a moment.",
            429
          );
        } else {
          lastError = new OsmServiceError(
            "http",
            candidate.status === 504 ? 504 : 502,
            `Public OpenStreetMap Overpass server is busy or returned HTTP ${candidate.status}.`,
            candidate.status
          );
        }
        continue;
      }

      let candidatePayload: { elements?: OverpassElement[]; remark?: string };
      try {
        candidatePayload = (await candidate.json()) as {
          elements?: OverpassElement[];
          remark?: string;
        };
      } catch {
        lastError = new OsmServiceError(
          "parse",
          502,
          "Failed to parse JSON response from OpenStreetMap Overpass."
        );
        continue;
      }

      if (!candidatePayload || !Array.isArray(candidatePayload.elements)) {
        lastError = new OsmServiceError(
          "parse",
          502,
          "Unexpected response format from OpenStreetMap Overpass."
        );
        continue;
      }

      payload = candidatePayload;
      break;
    } catch (err) {
      if (isTimeoutError(err)) {
        lastError = new OsmServiceError(
          "timeout",
          504,
          "Public OpenStreetMap Overpass servers timed out before returning nearby places."
        );
      } else {
        lastError = new OsmServiceError(
          "network",
          503,
          "Could not reach OpenStreetMap Overpass."
        );
      }
    }
  }

  if (!payload) {
    throw (
      lastError ??
      new OsmServiceError(
        "network",
        503,
        "Could not reach OpenStreetMap Overpass."
      )
    );
  }
  const elements = payload.elements ?? [];

  const seenNames = new Set<string>();
  const places: Place[] = [];

  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = tags.name?.trim();
    if (!name) continue;

    const dedupeKey = name.toLowerCase();
    if (seenNames.has(dedupeKey)) continue;

    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== "number" || typeof lng !== "number") continue;

    seenNames.add(dedupeKey);
    const inferredCategory =
      category === "all" ? inferCategory(tags) : category;
    const detailBits = [
      tags.cuisine ? `Cuisine: ${tags.cuisine}` : null,
      tags.opening_hours ? `Hours: ${tags.opening_hours}` : null,
      tags.religion ? `Tradition: ${tags.religion}` : null,
    ].filter(Boolean);

    places.push({
      id: `osm-${el.type}-${el.id}`,
      name,
      destination: city.trim(),
      category: inferredCategory,
      description:
        detailBits.length > 0
          ? `${detailBits.join(" · ")} (OpenStreetMap)`
          : "Live place from OpenStreetMap — verify hours and details locally.",
      estimatedCostInr: 0,
      priceNote: "Check locally (OSM)",
      bestSeason: "Check locally",
      address: buildAddress(tags, city.trim()),
      durationLabel: "Flexible",
      coordinates: { lat, lng },
      source: "osm",
      osmMeta: {
        cuisine: tags.cuisine?.trim() || undefined,
        openingHours: tags.opening_hours?.trim() || undefined,
        religion: tags.religion?.trim() || undefined,
        dietVegetarian:
          tags["diet:vegetarian"]?.trim() ||
          tags["diet:vegan"]?.trim() ||
          undefined,
        amenity: tags.amenity?.trim() || undefined,
      },
    });
    if (places.length >= maxPlaces) {
      break;
    }
  }

  const retrievedAt = new Date().toISOString();
  const output = {
    cityDisplayName: geo.displayName,
    places,
    retrievedAt,
  };
  setCached(cacheKey, output);
  return {
    ...output,
    cached: false,
  };
}
