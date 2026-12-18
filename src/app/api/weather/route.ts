import { NextResponse } from "next/server";
import {
  checkPerProcessRateLimit,
  getClientRateLimitKey,
  sanitizeSearchInput,
} from "@/lib/rateLimitServer";
import {
  fetchLiveWeatherForecast,
  WeatherServiceError,
} from "@/lib/weatherServer";

export async function GET(request: Request) {
  const rate = checkPerProcessRateLimit(
    getClientRateLimitKey(request, "weather"),
    { maxRequests: 20, windowMs: 60_000 }
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        reason: "quota_exceeded",
        message: "Too many weather requests in a short period. Please wait a moment and retry.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const query = sanitizeSearchInput(searchParams.get("q") ?? "", 120);

  if (!query) {
    return NextResponse.json(
      {
        ok: false,
        reason: "invalid_query",
        message: "Enter between 2 and 120 valid characters for a destination.",
      },
      { status: 400 }
    );
  }

  try {
    const report = await fetchLiveWeatherForecast(query);
    return NextResponse.json({
      ok: true,
      report,
      attribution: {
        label: "Powered by WeatherAPI.com",
        href: "https://www.weatherapi.com/",
      },
    });
  } catch (err) {
    if (err instanceof WeatherServiceError) {
      return NextResponse.json(
        {
          ok: false,
          reason: err.reason,
          message: err.message,
        },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        reason: "provider_error",
        message: "Live weather lookup failed unexpectedly. Please try again.",
      },
      { status: 503 }
    );
  }
}
