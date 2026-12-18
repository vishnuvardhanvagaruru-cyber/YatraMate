import { NextResponse } from "next/server";
import { getServerSupabaseClient } from "@/lib/supabase/server";

const SAFE_HOST_PATTERN = /^[a-z0-9.-]+(?::\d+)?$/i;

function getAllowedForwardedHosts(requestUrl: URL): Set<string> {
  const allowed = new Set<string>([requestUrl.host.toLowerCase()]);

  const envOrigins = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  ];

  for (const candidate of envOrigins) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.host) {
        allowed.add(parsed.host.toLowerCase());
      }
    } catch {
      // Ignore malformed env origin strings
    }
  }

  return allowed;
}

function sanitizeRelativeNextPath(rawNext: string | null): string {
  if (!rawNext) return "/";
  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return "/";
  }

  try {
    const check = new URL(trimmed, "https://app.invalid");
    if (check.origin !== "https://app.invalid") {
      return "/";
    }
    return `${check.pathname}${check.search}${check.hash}`;
  } catch {
    return "/";
  }
}

function buildRedirectUrl(
  request: Request,
  requestUrl: URL,
  relativePath: string
): URL | string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  const isLocalEnv = process.env.NODE_ENV === "development";

  if (
    !isLocalEnv &&
    forwardedHost &&
    SAFE_HOST_PATTERN.test(forwardedHost) &&
    getAllowedForwardedHosts(requestUrl).has(forwardedHost.toLowerCase())
  ) {
    return `https://${forwardedHost}${relativePath}`;
  }

  return new URL(relativePath, requestUrl.origin);
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const safeNext = sanitizeRelativeNextPath(requestUrl.searchParams.get("next"));

  if (code) {
    const supabase = await getServerSupabaseClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(
          buildRedirectUrl(request, requestUrl, safeNext)
        );
      }
    }
  }

  return NextResponse.redirect(
    buildRedirectUrl(request, requestUrl, "/login?error=auth_callback_failed")
  );
}
