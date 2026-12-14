import { NextResponse } from "next/server";
import {
  fetchLiveWeatherForecast,
  WeatherServiceError,
} from "@/lib/weatherServer";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();

  if (query.length < 2 || query.length > 120) {
    return NextResponse.json(
      {
        ok: false,
        reason: "invalid_query",
        message: "Enter between 2 and 120 characters for a destination.",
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
