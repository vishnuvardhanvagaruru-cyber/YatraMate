export interface WeatherForecastDay {
  date: string;
  conditionText: string;
  minTempC: number;
  maxTempC: number;
  avgTempC: number;
  chanceOfRainPct: number | null;
  totalPrecipMm: number;
  maxWindKph: number;
  avgHumidity: number;
  uv: number;
}

export interface LiveWeatherReport {
  locationName: string;
  region: string;
  country: string;
  localTime: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    conditionText: string;
    humidity: number;
    windKph: number;
    lastUpdated: string;
  };
  forecastDays: WeatherForecastDay[];
  cached: boolean;
  retrievedAt: string;
}

export type WeatherErrorReason =
  | "missing_key"
  | "invalid_query"
  | "no_results"
  | "quota_exceeded"
  | "provider_error";

export class WeatherServiceError extends Error {
  readonly reason: WeatherErrorReason;
  readonly statusCode: number;

  constructor(reason: WeatherErrorReason, statusCode: number, message: string) {
    super(message);
    this.name = "WeatherServiceError";
    this.reason = reason;
    this.statusCode = statusCode;
  }
}

// WeatherAPI caching policy: cache current conditions <= 60 min and forecasts <= 24 hours.
// A shared 30-minute TTL on forecast.json keeps both current conditions and 3-day forecasts compliant.
const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

interface CachedWeatherEntry {
  expiresAt: number;
  report: Omit<LiveWeatherReport, "cached">;
}

const weatherCache = new Map<string, CachedWeatherEntry>();
const inflightWeather = new Map<
  string,
  Promise<Omit<LiveWeatherReport, "cached">>
>();

function getCachedWeather(
  key: string
): Omit<LiveWeatherReport, "cached"> | null {
  const entry = weatherCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    weatherCache.delete(key);
    return null;
  }
  return entry.report;
}

function setCachedWeather(
  key: string,
  report: Omit<LiveWeatherReport, "cached">
): void {
  if (weatherCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = weatherCache.keys().next().value;
    if (oldest) {
      weatherCache.delete(oldest);
    }
  }
  weatherCache.set(key, {
    expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
    report,
  });
}

interface WeatherApiRawResponse {
  error?: {
    code?: number;
    message?: string;
  };
  location?: {
    name?: string;
    region?: string;
    country?: string;
    localtime?: string;
  };
  current?: {
    temp_c?: number;
    feelslike_c?: number;
    humidity?: number;
    wind_kph?: number;
    last_updated?: string;
    condition?: {
      text?: string;
    };
  };
  forecast?: {
    forecastday?: Array<{
      date?: string;
      day?: {
        maxtemp_c?: number;
        mintemp_c?: number;
        avgtemp_c?: number;
        maxwind_kph?: number;
        totalprecip_mm?: number;
        avghumidity?: number;
        daily_chance_of_rain?: number;
        uv?: number;
        condition?: {
          text?: string;
        };
      };
    }>;
  };
}

export async function fetchLiveWeatherForecast(
  query: string
): Promise<LiveWeatherReport> {
  const apiKey = process.env.WEATHERAPI_API_KEY?.trim();
  if (!apiKey) {
    throw new WeatherServiceError(
      "missing_key",
      503,
      "Live WeatherAPI forecasts are unavailable because WEATHERAPI_API_KEY is not configured on the server."
    );
  }

  const trimmed = query.trim().replace(/\s+/g, " ");
  if (trimmed.length < 2 || trimmed.length > 120) {
    throw new WeatherServiceError(
      "invalid_query",
      400,
      "Enter between 2 and 120 characters for a destination."
    );
  }

  const cacheKey = `weather:3d:${trimmed.toLowerCase()}`;
  const cached = getCachedWeather(cacheKey);
  if (cached) {
    return {
      ...cached,
      cached: true,
    };
  }

  const existingInflight = inflightWeather.get(cacheKey);
  if (existingInflight) {
    const shared = await existingInflight;
    return {
      ...shared,
      cached: true,
    };
  }

  const work = (async (): Promise<Omit<LiveWeatherReport, "cached">> => {

  // Free plan supports up to 3 days on forecast.json.
  // Never log this URL or interpolate apiKey into error strings.
  const endpointUrl = `https://api.weatherapi.com/v1/forecast.json?key=${encodeURIComponent(
    apiKey
  )}&q=${encodeURIComponent(trimmed)}&days=3&aqi=no&alerts=no`;

  let res: Response;
  try {
    res = await fetch(endpointUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    throw new WeatherServiceError(
      "provider_error",
      isTimeout ? 504 : 503,
      isTimeout
        ? "WeatherAPI timed out before returning a forecast."
        : "Could not reach WeatherAPI right now. Check network connectivity and try again."
    );
  }

  let payload: WeatherApiRawResponse;
  try {
    payload = (await res.json()) as WeatherApiRawResponse;
  } catch {
    throw new WeatherServiceError(
      "provider_error",
      502,
      "WeatherAPI returned an invalid non-JSON response."
    );
  }

  if (!res.ok || payload.error) {
    const code = payload.error?.code;
    if (code === 1006) {
      throw new WeatherServiceError(
        "no_results",
        404,
        `No matching weather location found for "${trimmed}". Try a city name such as Jaipur or Varanasi.`
      );
    }
    if (code === 1002 || code === 2006 || code === 2008) {
      throw new WeatherServiceError(
        "provider_error",
        502,
        "WeatherAPI rejected the configured server key. Verify WEATHERAPI_API_KEY."
      );
    }
    if (code === 2007 || code === 2009 || res.status === 429) {
      throw new WeatherServiceError(
        "quota_exceeded",
        429,
        "WeatherAPI free-plan quota or request limit was reached. Please try again later."
      );
    }
    throw new WeatherServiceError(
      "provider_error",
      502,
      `WeatherAPI returned HTTP ${res.status} while loading the forecast.`
    );
  }

  const rawDays = payload.forecast?.forecastday;
  if (
    !payload.location?.name ||
    !payload.current ||
    !Array.isArray(rawDays) ||
    rawDays.length === 0
  ) {
    throw new WeatherServiceError(
      "no_results",
      404,
      `WeatherAPI did not return a 3-day forecast for "${trimmed}".`
    );
  }

  const forecastDays: WeatherForecastDay[] = rawDays.slice(0, 3).map((d) => ({
    date: d.date ?? "",
    conditionText: d.day?.condition?.text ?? "Condition unavailable",
    minTempC: Number(d.day?.mintemp_c ?? 0),
    maxTempC: Number(d.day?.maxtemp_c ?? 0),
    avgTempC: Number(d.day?.avgtemp_c ?? 0),
    chanceOfRainPct:
      typeof d.day?.daily_chance_of_rain === "number"
        ? d.day.daily_chance_of_rain
        : null,
    totalPrecipMm: Number(d.day?.totalprecip_mm ?? 0),
    maxWindKph: Number(d.day?.maxwind_kph ?? 0),
    avgHumidity: Number(d.day?.avghumidity ?? 0),
    uv: Number(d.day?.uv ?? 0),
  }));

  const retrievedAt = new Date().toISOString();
  const report: Omit<LiveWeatherReport, "cached"> = {
    locationName: payload.location.name,
    region: payload.location.region ?? "",
    country: payload.location.country ?? "",
    localTime: payload.location.localtime ?? "",
    current: {
      tempC: Number(payload.current.temp_c ?? 0),
      feelsLikeC: Number(payload.current.feelslike_c ?? 0),
      conditionText:
        payload.current.condition?.text ?? "Condition unavailable",
      humidity: Number(payload.current.humidity ?? 0),
      windKph: Number(payload.current.wind_kph ?? 0),
      lastUpdated: payload.current.last_updated ?? retrievedAt,
    },
    forecastDays,
    retrievedAt,
  };

    setCachedWeather(cacheKey, report);
    return report;
  })();

  inflightWeather.set(cacheKey, work);
  try {
    const report = await work;
    return {
      ...report,
      cached: false,
    };
  } finally {
    inflightWeather.delete(cacheKey);
  }
}
