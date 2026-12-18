import type { Place, PlaceCategory } from "@/types/travel";

const OSM_USER_AGENT = "YatraMate-v2/0.1 (local-travel-planner)";
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const NOMINATIM_MIN_INTERVAL_MS = 1100;
// Geoapify Free plan allows 3,000 credits/day; keep a conservative daily safety cap.
const GEOAPIFY_DAILY_SAFE_CAP = 2900;
const GEOAPIFY_RESULT_LIMIT = 20;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

export type OsmErrorKind =
  | "missing_key"
  | "quota_exceeded"
  | "rate_limit"
  | "timeout"
  | "http"
  | "network"
  | "parse"
  | "invalid_result"
  | "no_results";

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
  provider?: "nominatim" | "photon";
}

const cache = new Map<string, CacheEntry<unknown>>();
const inflightGeocode = new Map<string, Promise<GeocodeResult | null>>();
const inflightPlaces = new Map<
  string,
  Promise<{
    cityDisplayName: string;
    places: Place[];
    retrievedAt: string;
  }>
>();
let lastNominatimCallAt = 0;
let nominatimQueue: Promise<void> = Promise.resolve();
let lastPhotonCallAt = 0;
let photonQueue: Promise<void> = Promise.resolve();
let geoapifyCountDate = "";
let geoapifyDailyRequests = 0;

function hasReachedGeoapifyDailyCap(): boolean {
  const todayUtc = new Date().toISOString().slice(0, 10);
  if (geoapifyCountDate !== todayUtc) {
    geoapifyCountDate = todayUtc;
    geoapifyDailyRequests = 0;
  }
  return geoapifyDailyRequests >= GEOAPIFY_DAILY_SAFE_CAP;
}

function checkAndIncrementGeoapifyDailyCounter(): boolean {
  if (hasReachedGeoapifyDailyCap()) {
    return false;
  }
  geoapifyDailyRequests += 1;
  return true;
}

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

async function scheduleRateLimited<T>(
  getLastAt: () => number,
  setLastAt: (ts: number) => void,
  getQueue: () => Promise<void>,
  setQueue: (next: Promise<void>) => void,
  fn: () => Promise<T>
): Promise<T> {
  const run = getQueue().then(async () => {
    const now = Date.now();
    const waitMs = Math.max(0, NOMINATIM_MIN_INTERVAL_MS - (now - getLastAt()));
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    setLastAt(Date.now());
    return fn();
  });

  setQueue(
    run.then(
      () => undefined,
      () => undefined
    )
  );

  return run;
}

function scheduleNominatim<T>(fn: () => Promise<T>): Promise<T> {
  return scheduleRateLimited(
    () => lastNominatimCallAt,
    (ts) => {
      lastNominatimCallAt = ts;
    },
    () => nominatimQueue,
    (q) => {
      nominatimQueue = q;
    },
    fn
  );
}

function schedulePhoton<T>(fn: () => Promise<T>): Promise<T> {
  return scheduleRateLimited(
    () => lastPhotonCallAt,
    (ts) => {
      lastPhotonCallAt = ts;
    },
    () => photonQueue,
    (q) => {
      photonQueue = q;
    },
    fn
  );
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
        signal: AbortSignal.timeout(12000),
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
      provider: "nominatim",
    };
  });
}

interface PhotonFeatureCollection {
  type?: string;
  features?: Array<{
    geometry?: {
      coordinates?: unknown[];
    };
    properties?: {
      name?: string;
      street?: string;
      locality?: string;
      district?: string;
      city?: string;
      state?: string;
      country?: string;
    };
  }>;
}

async function requestPhotonOnce(
  queryText: string
): Promise<GeocodeResult | null> {
  return schedulePhoton(async () => {
    const url = `https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(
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
          "Fallback Photon geocoder timed out before returning a response."
        );
      }
      throw new OsmServiceError(
        "network",
        503,
        "Could not reach fallback Photon geocoder."
      );
    }

    if (!res.ok) {
      if (res.status === 429) {
        throw new OsmServiceError(
          "rate_limit",
          429,
          "Fallback Photon geocoder rate limit reached.",
          429
        );
      }
      throw new OsmServiceError(
        "http",
        502,
        `Fallback Photon geocoder returned HTTP ${res.status}.`,
        res.status
      );
    }

    let data: PhotonFeatureCollection;
    try {
      data = (await res.json()) as PhotonFeatureCollection;
    } catch {
      throw new OsmServiceError(
        "parse",
        502,
        "Failed to parse JSON response from fallback Photon geocoder."
      );
    }

    if (!data || !Array.isArray(data.features)) {
      throw new OsmServiceError(
        "parse",
        502,
        "Unexpected response format from fallback Photon geocoder."
      );
    }

    if (data.features.length === 0) {
      return null;
    }

    const first = data.features[0];
    const coords = first?.geometry?.coordinates;
    const lng = Array.isArray(coords) ? Number(coords[0]) : Number.NaN;
    const lat = Array.isArray(coords) ? Number(coords[1]) : Number.NaN;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new OsmServiceError(
        "invalid_result",
        502,
        "Fallback Photon geocoder returned invalid coordinates."
      );
    }

    const props = first.properties ?? {};
    const parts = Array.from(
      new Set(
        [
          props.name,
          props.street,
          props.locality || props.district || props.city,
          props.state,
          props.country,
        ].filter((v): v is string => Boolean(v && v.trim()))
      )
    );

    return {
      displayName: parts.length > 0 ? parts.join(", ") : queryText,
      lat,
      lng,
      provider: "photon",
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
  const trimmed = query.trim().replace(/\s+/g, " ");
  const normalized = trimmed.toLowerCase();
  if (normalized.length < 2) return null;

  const cacheKey = `geo:${normalized}`;
  const cached = getCached<GeocodeResult | null>(cacheKey);
  if (cached !== null) {
    return cached;
  }

  const existingInflight = inflightGeocode.get(cacheKey);
  if (existingInflight) {
    return existingInflight;
  }

  const runPromise = (async (): Promise<GeocodeResult | null> => {
    let nominatimError: OsmServiceError | null = null;
    let primary: GeocodeResult | null = null;

    try {
      primary = await requestNominatimOnce(trimmed);
    } catch (err) {
      nominatimError =
        err instanceof OsmServiceError
          ? err
          : new OsmServiceError(
              "network",
              503,
              "OpenStreetMap Nominatim failed before returning a response."
            );
    }

    if (primary) {
      setCached(cacheKey, primary);
      return primary;
    }

    // Only when Nominatim cleanly returned [] (no match), check sh->s Romanization
    // on the place name (e.g. Dashashwamedh -> Dasaswamedh in OSM India).
    if (!nominatimError) {
      const altQuery = buildTransliterationFallback(trimmed);
      if (altQuery) {
        const altCacheKey = `geo:${altQuery.toLowerCase()}`;
        const altCached = getCached<GeocodeResult | null>(altCacheKey);
        if (altCached !== null) {
          setCached(cacheKey, altCached);
          return altCached;
        }

        try {
          const altResult = await requestNominatimOnce(altQuery);
          if (altResult) {
            setCached(altCacheKey, altResult);
            setCached(cacheKey, altResult);
            return altResult;
          }
        } catch (err) {
          nominatimError =
            err instanceof OsmServiceError
              ? err
              : new OsmServiceError(
                  "network",
                  503,
                  "OpenStreetMap Nominatim failed on transliteration retry."
                );
        }
      }

      return null;
    }

    // Sequential fallback to Komoot Photon (OSM-backed) ONLY when Nominatim erred
    // (timeout, rate limit, HTTP, or network failure). Never run in parallel.
    try {
      const photonResult = await requestPhotonOnce(trimmed);
      if (photonResult) {
        setCached(cacheKey, photonResult);
        return photonResult;
      }
      return null;
    } catch {
      throw nominatimError;
    }
  })();

  inflightGeocode.set(cacheKey, runPromise);
  try {
    return await runPromise;
  } finally {
    inflightGeocode.delete(cacheKey);
  }
}

interface GeoapifyRawOsmTags {
  amenity?: string;
  cuisine?: string;
  opening_hours?: string;
  religion?: string;
  "diet:vegetarian"?: string;
  "diet:vegan"?: string;
}

interface GeoapifyFeature {
  geometry?: {
    coordinates?: unknown[];
  };
  properties?: {
    place_id?: string;
    name?: string;
    formatted?: string;
    address_line1?: string;
    address_line2?: string;
    housenumber?: string;
    street?: string;
    suburb?: string;
    city?: string;
    lat?: number;
    lon?: number;
    categories?: string[];
    opening_hours?: string;
    catering?: {
      cuisine?: string;
      diet?: {
        vegetarian?: boolean;
        vegan?: boolean;
      };
    };
    datasource?: {
      raw?: GeoapifyRawOsmTags;
    };
  };
}

interface GeoapifyPlacesResponse {
  type?: string;
  features?: GeoapifyFeature[];
}

function getGeoapifyCategories(category: PlaceCategory | "all"): string {
  switch (category) {
    case "attraction":
      return "tourism.sights,tourism.attraction";
    case "food":
      return "catering.restaurant,catering.cafe,catering.fast_food";
    case "hotel":
      return "accommodation.hotel,accommodation.guest_house,accommodation.hostel";
    case "temple":
      return "religion.place_of_worship,tourism.sights.place_of_worship";
    case "transport":
      return "public_transport";
    case "shopping":
      return "commercial.shopping_mall,commercial.marketplace,commercial.department_store";
    case "all":
    default:
      return "tourism.sights,tourism.attraction,catering.restaurant,catering.cafe,accommodation.hotel,religion.place_of_worship";
  }
}

function inferCategoryFromGeoapify(
  categories: string[],
  rawAmenity?: string
): PlaceCategory {
  const joined = categories.join(",");
  if (
    joined.includes("place_of_worship") ||
    rawAmenity === "place_of_worship"
  ) {
    return "temple";
  }
  if (joined.includes("catering.")) {
    return "food";
  }
  if (joined.includes("accommodation.")) {
    return "hotel";
  }
  if (joined.includes("public_transport") || joined.includes("railway")) {
    return "transport";
  }
  if (joined.includes("commercial.")) {
    return "shopping";
  }
  return "attraction";
}

function buildGeoapifyAddress(
  props: NonNullable<GeoapifyFeature["properties"]>,
  fallbackCity: string
): string {
  if (props.formatted?.trim()) {
    return props.formatted.trim();
  }
  const lines = [props.address_line1, props.address_line2]
    .map((v) => v?.trim())
    .filter(Boolean);
  if (lines.length > 0) {
    return lines.join(", ");
  }
  const parts = [
    props.housenumber,
    props.street,
    props.suburb,
    props.city ?? fallbackCity,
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
  const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();
  if (!geoapifyKey) {
    throw new OsmServiceError(
      "missing_key",
      503,
      "Live place search requires GEOAPIFY_API_KEY to be configured on the server."
    );
  }

  const cleanedCity = city.trim().replace(/\s+/g, " ");
  const normalizedCity = cleanedCity.toLowerCase();
  const cacheKey = `places:geoapify:${normalizedCity}:${category}`;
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

  const existingInflight = inflightPlaces.get(cacheKey);
  if (existingInflight) {
    const shared = await existingInflight;
    return {
      ...shared,
      cached: true,
    };
  }

  if (hasReachedGeoapifyDailyCap()) {
    throw new OsmServiceError(
      "quota_exceeded",
      429,
      "Daily Geoapify free-plan request safety cap reached. Try cached results or wait until tomorrow."
    );
  }

  const work = (async () => {
    const geo = await geocodeQueryWithOsm(cleanedCity);
    if (!geo) {
      throw new OsmServiceError(
        "no_results",
        404,
        `Could not locate "${cleanedCity}" via OpenStreetMap geocoding.`
      );
    }

    if (!checkAndIncrementGeoapifyDailyCounter()) {
      throw new OsmServiceError(
        "quota_exceeded",
        429,
        "Daily Geoapify free-plan request safety cap reached. Try cached results or wait until tomorrow."
      );
    }

  const categoriesParam = getGeoapifyCategories(category);
  const filterParam = `circle:${geo.lng},${geo.lat},5000`;
  const biasParam = `proximity:${geo.lng},${geo.lat}`;
  // Never log endpointUrl or interpolate geoapifyKey into error messages.
  const endpointUrl = `https://api.geoapify.com/v2/places?categories=${encodeURIComponent(
    categoriesParam
  )}&filter=${encodeURIComponent(filterParam)}&bias=${encodeURIComponent(
    biasParam
  )}&limit=${GEOAPIFY_RESULT_LIMIT}&apiKey=${encodeURIComponent(geoapifyKey)}`;

  let res: Response;
  try {
    res = await fetch(endpointUrl, {
      headers: {
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
  } catch (err) {
    if (isTimeoutError(err)) {
      throw new OsmServiceError(
        "timeout",
        504,
        "Geoapify Places API timed out before returning results."
      );
    }
    throw new OsmServiceError(
      "network",
      503,
      "Could not reach Geoapify Places API. Check network connectivity and retry."
    );
  }

  if (!res.ok) {
    if (res.status === 429 || res.status === 402) {
      throw new OsmServiceError(
        "quota_exceeded",
        429,
        "Geoapify Places API free-plan rate or daily credit limit was reached. Please try again later.",
        res.status
      );
    }
    if (res.status === 401 || res.status === 403) {
      throw new OsmServiceError(
        "http",
        502,
        "Geoapify rejected the server API key configuration. Verify GEOAPIFY_API_KEY.",
        res.status
      );
    }
    throw new OsmServiceError(
      "http",
      res.status === 504 ? 504 : 502,
      `Geoapify Places API returned HTTP ${res.status}.`,
      res.status
    );
  }

  let payload: GeoapifyPlacesResponse;
  try {
    payload = (await res.json()) as GeoapifyPlacesResponse;
  } catch {
    throw new OsmServiceError(
      "parse",
      502,
      "Failed to parse JSON response from Geoapify Places API."
    );
  }

  if (!payload || !Array.isArray(payload.features)) {
    throw new OsmServiceError(
      "parse",
      502,
      "Unexpected response format from Geoapify Places API."
    );
  }

  const seenNames = new Set<string>();
  const places: Place[] = [];

  for (const feature of payload.features) {
    const props = feature.properties;
    if (!props) continue;

    const name = props.name?.trim();
    if (!name) continue;

    const dedupeKey = name.toLowerCase();
    if (seenNames.has(dedupeKey)) continue;

    const coords = feature.geometry?.coordinates;
    const lng =
      typeof props.lon === "number"
        ? props.lon
        : Array.isArray(coords)
        ? Number(coords[0])
        : Number.NaN;
    const lat =
      typeof props.lat === "number"
        ? props.lat
        : Array.isArray(coords)
        ? Number(coords[1])
        : Number.NaN;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    seenNames.add(dedupeKey);

    const rawTags = props.datasource?.raw;
    const inferredCategory =
      category === "all"
        ? inferCategoryFromGeoapify(props.categories ?? [], rawTags?.amenity)
        : category;

    const cuisine =
      props.catering?.cuisine?.trim() || rawTags?.cuisine?.trim() || undefined;
    const openingHours =
      props.opening_hours?.trim() || rawTags?.opening_hours?.trim() || undefined;
    const religion = rawTags?.religion?.trim() || undefined;
    const dietVegetarian =
      rawTags?.["diet:vegetarian"]?.trim() ||
      rawTags?.["diet:vegan"]?.trim() ||
      (props.catering?.diet?.vegetarian
        ? "yes"
        : props.catering?.diet?.vegan
        ? "vegan"
        : undefined);

    const detailBits = [
      cuisine ? `Cuisine: ${cuisine}` : null,
      openingHours ? `Hours: ${openingHours}` : null,
      religion ? `Tradition: ${religion}` : null,
    ].filter(Boolean);

    places.push({
      id: props.place_id
        ? `geoapify-${props.place_id}`
        : `geoapify-${lat.toFixed(5)}-${lng.toFixed(5)}`,
      name,
      destination: cleanedCity,
      category: inferredCategory,
      description:
        detailBits.length > 0
          ? `${detailBits.join(" · ")} (Geoapify / OSM)`
          : "Live place from Geoapify (OpenStreetMap data) — verify hours and details locally.",
      estimatedCostInr: 0,
      priceNote: "Check locally (OSM)",
      bestSeason: "Check locally",
      address: buildGeoapifyAddress(props, cleanedCity),
      durationLabel: "Flexible",
      coordinates: { lat, lng },
      source: "osm",
      osmMeta: {
        cuisine,
        openingHours,
        religion,
        dietVegetarian,
        amenity: rawTags?.amenity?.trim() || undefined,
      },
    });

    if (places.length >= GEOAPIFY_RESULT_LIMIT) {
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
    return output;
  })();

  inflightPlaces.set(cacheKey, work);
  try {
    const result = await work;
    return {
      ...result,
      cached: false,
    };
  } finally {
    inflightPlaces.delete(cacheKey);
  }
}
