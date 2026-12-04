"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Info,
  KeyRound,
  LogIn,
  Mail,
  UploadCloud,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

export function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackError = searchParams.get("error");

  const {
    supabaseConfigured,
    user,
    syncMode,
    pendingLocalTrips,
    importPendingLocalTrips,
    signOut,
  } = useYatraMate();

  const [authTab, setAuthTab] = useState<"signin" | "signup" | "magic">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(() =>
    callbackError === "auth_callback_failed"
      ? {
          tone: "error",
          text: "Sign-in callback could not be verified. Please try signing in again.",
        }
      : null
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getBrowserSupabaseClient();
    if (!supabase) {
      setFeedback({
        tone: "error",
        text: "Supabase environment variables are not configured yet. Continuing in Local Demo Mode.",
      });
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFeedback({ tone: "error", text: "Please enter your email address." });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const redirectTo = `${window.location.origin}/auth/callback`;

      if (authTab === "magic") {
        const { error } = await supabase.auth.signInWithOtp({
          email: trimmedEmail,
          options: { emailRedirectTo: redirectTo },
        });
        if (error) {
          setFeedback({ tone: "error", text: error.message });
        } else {
          setFeedback({
            tone: "success",
            text: "Check your inbox for your YatraMate sign-in link.",
          });
        }
        return;
      }

      if (!password) {
        setFeedback({ tone: "error", text: "Please enter your password." });
        return;
      }

      if (authTab === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) {
          setFeedback({ tone: "error", text: error.message });
        } else {
          setFeedback({
            tone: "success",
            text: "Signed in! Loading your cloud trips...",
          });
          router.push("/trips");
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (error) {
          setFeedback({ tone: "error", text: error.message });
        } else if (data.session) {
          setFeedback({
            tone: "success",
            text: "Account ready and signed in!",
          });
          router.push("/trips");
        } else {
          setFeedback({
            tone: "success",
            text: "Account created. Check your email to confirm before signing in.",
          });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportNow = async () => {
    setImporting(true);
    const res = await importPendingLocalTrips();
    setImporting(false);
    setFeedback({
      tone: res.failedCount > 0 ? "error" : "success",
      text: res.message,
    });
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-700 text-white">
              <Cloud className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                Account &amp; Cross-Device Sync
              </h1>
              <p className="text-xs text-stone-500 sm:text-sm">
                Current mode:{" "}
                <span className="font-semibold text-stone-800">
                  {syncMode === "cloud"
                    ? "Cloud Sync Active (ym2_*)"
                    : "Local Demo Mode"}
                </span>
              </p>
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`mt-5 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium sm:text-sm ${
                feedback.tone === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : feedback.tone === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-900"
                  : "border-sky-200 bg-sky-50 text-sky-900"
              }`}
            >
              {feedback.tone === "success" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {!supabaseConfigured ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950 sm:text-sm">
                <p className="font-bold">Local Demo Mode is Active</p>
                <p className="mt-1">
                  Supabase credentials are not set in this workspace yet, so all
                  trips and saved places stay safely in your browser.
                </p>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-700">
                <p className="flex items-center gap-1.5 font-semibold text-stone-900">
                  <KeyRound className="h-4 w-4 text-teal-700" />
                  To enable cloud sync, add these public variables to{" "}
                  <code>.env.local</code>:
                </p>
                <pre className="mt-2 overflow-x-auto rounded-xl bg-stone-900 p-3 text-[11px] text-stone-100">
{`NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-publishable-or-anon-key>`}
                </pre>
                <p className="mt-2 text-[11px] text-stone-500">
                  Only use your publishable/anon key here — never a secret or
                  service-role key.
                </p>
              </div>

              <Link
                href="/"
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
              >
                Continue in Local Demo Mode
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : user ? (
            <div className="mt-6 space-y-5">
              <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-sm text-teal-950">
                <p className="font-semibold">Signed in as</p>
                <p className="mt-0.5 font-mono text-xs text-teal-800 sm:text-sm">
                  {user.email ?? user.id}
                </p>
              </div>

              {pendingLocalTrips.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
                  <p className="text-sm font-bold text-amber-950">
                    {pendingLocalTrips.length} local{" "}
                    {pendingLocalTrips.length === 1 ? "trip" : "trips"} available
                    to import
                  </p>
                  <p className="mt-1 text-xs text-amber-900">
                    Importing creates new cloud rows using deterministic IDs so
                    retrying never duplicates or overwrites existing cloud trips.
                  </p>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => void handleImportNow()}
                    className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-950 disabled:opacity-60"
                  >
                    <UploadCloud className="h-4 w-4" />
                    {importing
                      ? "Importing..."
                      : "Import Local Trips to Cloud"}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/trips"
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  View Saved Trips
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              <div
                role="tablist"
                aria-label="Sign in method"
                className="inline-flex rounded-2xl bg-stone-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === "signin"}
                  onClick={() => setAuthTab("signin")}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    authTab === "signin"
                      ? "bg-white text-stone-900 shadow-sm"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === "signup"}
                  onClick={() => setAuthTab("signup")}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    authTab === "signup"
                      ? "bg-white text-stone-900 shadow-sm"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === "magic"}
                  onClick={() => setAuthTab("magic")}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    authTab === "magic"
                      ? "bg-white text-stone-900 shadow-sm"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Magic Link
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    Email Address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                </div>

                {authTab !== "magic" && (
                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold text-stone-700"
                    >
                      Password
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      autoComplete={
                        authTab === "signin" ? "current-password" : "new-password"
                      }
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
                  >
                    <LogIn className="h-4 w-4" />
                    {submitting
                      ? "Please wait..."
                      : authTab === "signin"
                      ? "Sign In"
                      : authTab === "signup"
                      ? "Create Account"
                      : "Send Magic Link"}
                  </button>

                  <Link
                    href="/"
                    className="inline-flex min-h-11 items-center rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
                  >
                    Continue in Local Demo Mode
                  </Link>
                </div>
              </form>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
