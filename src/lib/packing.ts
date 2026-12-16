import { addDaysToDateString, formatLocalDate } from "@/lib/date";
import type { LiveWeatherReport } from "@/lib/weatherServer";
import type { Trip } from "@/types/travel";

export const GENERAL_PACKING_ITEMS: string[] = [
  "Comfortable walking shoes with good grip, plus socks suitable for long walks.",
  "Breathable everyday layers along with one light outer layer for evenings or air-conditioned transit.",
  "Government photo ID, offline copies of accommodation/booking details, and a small pouch for temple locker tokens or change.",
  "Power bank, charging cables, adapter, and a refillable water bottle.",
  "Personal prescriptions, basic first-aid items, and oral rehydration packets.",
];

export type TripWeatherCoverage =
  | "covered"
  | "partial"
  | "out_of_range"
  | "no_trip";

export interface WeatherPackingAdvice {
  forecastStart: string;
  forecastEnd: string;
  forecastWindowTips: string[];
  coverage: TripWeatherCoverage;
  coverageMessage: string;
  tripLabel?: string;
  tripDateRange?: string;
}

export function buildWeatherApiPackingAdvice(
  report: LiveWeatherReport,
  matchingTrip?: Trip | null
): WeatherPackingAdvice {
  const days = report.forecastDays;
  const forecastStart = days[0]?.date ?? "";
  const forecastEnd = days[days.length - 1]?.date ?? forecastStart;

  const minTemps = days.map((d) => d.minTempC);
  const maxTemps = days.map((d) => d.maxTempC);
  const overallMinC =
    minTemps.length > 0 ? Math.min(...minTemps) : report.current.tempC;
  const overallMaxC =
    maxTemps.length > 0 ? Math.max(...maxTemps) : report.current.tempC;
  const maxRainPct = days.reduce<number | null>((acc, d) => {
    if (d.chanceOfRainPct === null) return acc;
    return acc === null ? d.chanceOfRainPct : Math.max(acc, d.chanceOfRainPct);
  }, null);
  const maxPrecipMm =
    days.length > 0 ? Math.max(...days.map((d) => d.totalPrecipMm)) : 0;
  const maxWindKph =
    days.length > 0
      ? Math.max(...days.map((d) => d.maxWindKph), report.current.windKph)
      : report.current.windKph;
  const maxUv = days.length > 0 ? Math.max(...days.map((d) => d.uv)) : 0;
  const maxHumidity =
    days.length > 0
      ? Math.max(...days.map((d) => d.avgHumidity), report.current.humidity)
      : report.current.humidity;

  const forecastWindowTips: string[] = [];

  if (overallMaxC >= 30) {
    forecastWindowTips.push(
      `Warm daytime highs up to ${overallMaxC}°C: pack breathable cotton or linen clothing and carry extra drinking water.`
    );
  }
  if (overallMinC <= 14) {
    forecastWindowTips.push(
      overallMinC <= 8
        ? `Cold lows down to ${overallMinC}°C: pack a warm jacket, thermal layer, and closed shoes for mornings and nights.`
        : `Cool lows around ${overallMinC}°C: bring a sweater or light jacket for early mornings and late evenings.`
    );
  }
  if ((maxRainPct !== null && maxRainPct >= 40) || maxPrecipMm >= 1) {
    forecastWindowTips.push(
      `Rain expected (${
        maxRainPct !== null ? `${maxRainPct}% max rain chance, ` : ""
      }up to ${maxPrecipMm} mm/day): bring a packable umbrella or rain jacket and waterproof pouch.`
    );
  }
  if (maxUv >= 6) {
    forecastWindowTips.push(
      `High UV (index up to ${maxUv}): pack UV-blocking sunglasses, a sun cap/hat, and sunscreen.`
    );
  }
  if (maxWindKph >= 25) {
    forecastWindowTips.push(
      `Breezy conditions (up to ${maxWindKph} km/h wind): bring a wind-resistant outer layer.`
    );
  }
  if (maxHumidity >= 75) {
    forecastWindowTips.push(
      `Humid air (up to ${maxHumidity}% humidity): prefer quick-dry fabrics and lightweight breathable layers.`
    );
  }
  if (forecastWindowTips.length === 0) {
    forecastWindowTips.push(
      `Moderate conditions forecasted (${overallMinC}°C to ${overallMaxC}°C): standard breathable daytime layers with one light evening layer should fit the next 3 days.`
    );
  }

  let coverage: TripWeatherCoverage = "no_trip";
  let coverageMessage = `WeatherAPI free-plan forecast covers ${days.length} day(s): ${formatLocalDate(
    forecastStart
  )} to ${formatLocalDate(forecastEnd)}.`;
  let tripLabel: string | undefined;
  let tripDateRange: string | undefined;

  if (matchingTrip && forecastStart && forecastEnd) {
    const tripEnd = addDaysToDateString(
      matchingTrip.startDate,
      Math.max(0, matchingTrip.days - 1)
    );
    tripLabel = matchingTrip.destination;
    tripDateRange = `${formatLocalDate(matchingTrip.startDate)} – ${formatLocalDate(
      tripEnd
    )}`;

    if (matchingTrip.startDate >= forecastStart && tripEnd <= forecastEnd) {
      coverage = "covered";
      coverageMessage = `Your ${matchingTrip.destination} trip (${tripDateRange}) falls within WeatherAPI's free ${days.length}-day forecast window (${formatLocalDate(
        forecastStart
      )} – ${formatLocalDate(forecastEnd)}).`;
    } else if (
      matchingTrip.startDate <= forecastEnd &&
      tripEnd >= forecastStart
    ) {
      coverage = "partial";
      coverageMessage = `WeatherAPI's free ${days.length}-day forecast (${formatLocalDate(
        forecastStart
      )} – ${formatLocalDate(
        forecastEnd
      )}) covers only part of your ${matchingTrip.destination} trip (${tripDateRange}). Use the general checklist below for later trip days and re-check closer to departure.`;
    } else {
      coverage = "out_of_range";
      coverageMessage = `Your ${matchingTrip.destination} trip (${tripDateRange}) is beyond WeatherAPI's free ${days.length}-day forecast range (${formatLocalDate(
        forecastStart
      )} – ${formatLocalDate(
        forecastEnd
      )}). Use the general packing checklist below and re-check live weather 1–3 days before departure—current conditions do not predict weather for your trip dates.`;
    }
  }

  return {
    forecastStart,
    forecastEnd,
    forecastWindowTips,
    coverage,
    coverageMessage,
    tripLabel,
    tripDateRange,
  };
}
