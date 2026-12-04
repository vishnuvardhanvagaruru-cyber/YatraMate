import { NextResponse } from "next/server";
import { getServerSupabaseClient } from "@/lib/supabase/server";

const SAFE_HOST_PATTERN = /^[a-z0-9.-]+(?::\d+)?$/i;

function buildRedirectUrl(
  request: Request,
  requestUrl: URL,
  relativePath: string
): URL | string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocalEnv = process.env.NODE_ENV === "development";

  if (!isLocalEnv && forwardedHost && SAFE_HOST_PATTERN.test(forwardedHost)) {
    return `https://${forwardedHost}${relativePath}`;
  }

  return new URL(relativePath, requestUrl.origin);
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextParam = requestUrl.searchParams.get("next") ?? "/";
  const safeNext =
    nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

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
