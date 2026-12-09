"use client";

import Link from "next/link";
import { useState } from "react";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Cloud,
  Info,
  LogIn,
  LogOut,
  MapPin,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  UploadCloud,
  User,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StorageScopeBadge } from "@/components/StorageScopeBadge";
import { useYatraMate } from "@/components/YatraMateProvider";
import type {
  BudgetTier,
  FoodPreference,
  LocalTravelPreferences,
  TravelStyle,
} from "@/types/travel";

function getMetadataDisplayName(user: SupabaseUser | null): string {
  const metadata = user?.user_metadata as Record<string, unknown> | undefined;
  if (!metadata) return "";

  const fullName =
    typeof metadata.full_name === "string" ? metadata.full_name.trim() : "";
  if (fullName) return fullName;

  const name = typeof metadata.name === "string" ? metadata.name.trim() : "";
  return name;
}

export function ProfileView() {
  const {
    syncMode,
    supabaseConfigured,
    user,
    authLoading,
    cloudLoading,
    cloudError,
    profile,
    trips,
    savedPlaceIds,
    pendingLocalTrips,
    saveProfile,
    importPendingLocalTrips,
    signOut,
  } = useYatraMate();

  const [feedback, setFeedback] = useState<{
    tone: "success" | "warning" | "info";
    text: string;
  } | null>(null);

  const savedDisplayName = profile.displayName.trim();
  const metadataFallbackName =
    syncMode === "cloud" && !cloudLoading ? getMetadataDisplayName(user) : "";
  const resolvedInitialDisplayName =
    savedDisplayName.length > 0 ? profile.displayName : metadataFallbackName;
  const usingMetadataInitial =
    savedDisplayName.length === 0 && metadataFallbackName.length > 0;

  const handleSaveProfile = async (input: {
    displayName: string;
    defaultTravelers: number;
  }): Promise<{ ok: boolean; message: string }> => {
    setFeedback(null);
    const res = await saveProfile(input);
    setFeedback({
      tone: res.ok ? "success" : "warning",
      text: res.message,
    });
    return res;
  };

  const handleImportLocal = async () => {
    const res = await importPendingLocalTrips();
    setFeedback({
      tone: res.failedCount > 0 ? "warning" : "success",
      text: res.message,
    });
    return res;
  };

  return (
    <AppShell>
      <ProfileInner
        key={`${syncMode}-${user?.id ?? "guest"}-${cloudLoading ? "loading" : "ready"}-${profile.updatedAt}-${resolvedInitialDisplayName}`}
        syncMode={syncMode}
        supabaseConfigured={supabaseConfigured}
        userEmail={user?.email ?? null}
        authLoading={authLoading}
        cloudLoading={cloudLoading}
        cloudError={cloudError}
        feedback={feedback}
        initialDisplayName={resolvedInitialDisplayName}
        usingMetadataInitial={usingMetadataInitial}
        initialDefaultTravelers={profile.defaultTravelers}
        updatedAt={profile.updatedAt}
        tripsCount={trips.length}
        savedPlacesCount={savedPlaceIds.length}
        pendingLocalCount={pendingLocalTrips.length}
        onSaveProfile={handleSaveProfile}
        onImportLocal={handleImportLocal}
        onSignOut={signOut}
      />
    </AppShell>
  );
}

interface ProfileInnerProps {
  syncMode: "cloud" | "demo";
  supabaseConfigured: boolean;
  userEmail: string | null;
  authLoading: boolean;
  cloudLoading: boolean;
  cloudError: string | null;
  feedback: {
    tone: "success" | "warning" | "info";
    text: string;
  } | null;
  initialDisplayName: string;
  usingMetadataInitial: boolean;
  initialDefaultTravelers: number;
  updatedAt: string;
  tripsCount: number;
  savedPlacesCount: number;
  pendingLocalCount: number;
  onSaveProfile: (input: {
    displayName: string;
    defaultTravelers: number;
  }) => Promise<{ ok: boolean; message: string }>;
  onImportLocal: () => Promise<{ failedCount: number; message: string }>;
  onSignOut: () => Promise<void>;
}

function ProfileInner({
  syncMode,
  supabaseConfigured,
  userEmail,
  authLoading,
  cloudLoading,
  cloudError,
  feedback,
  initialDisplayName,
  usingMetadataInitial,
  initialDefaultTravelers,
  updatedAt,
  tripsCount,
  savedPlacesCount,
  pendingLocalCount,
  onSaveProfile,
  onImportLocal,
  onSignOut,
}: ProfileInnerProps) {
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [defaultTravelers, setDefaultTravelers] = useState(
    String(initialDefaultTravelers)
  );
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(defaultTravelers, 10);
    if (Number.isNaN(parsed) || parsed < 1 || parsed > 20) {
      setValidationError("Default traveler count must be between 1 and 20.");
      return;
    }

    setValidationError(null);
    setSaving(true);
    await onSaveProfile({
      displayName,
      defaultTravelers: parsed,
    });
    setSaving(false);
  };

  const handleImport = async () => {
    setImporting(true);
    await onImportLocal();
    setImporting(false);
  };

  const formattedUpdatedAt = (() => {
    const parsed = new Date(updatedAt);
    if (Number.isNaN(parsed.getTime())) return null;
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parsed);
  })();

  const activeAlert = validationError
    ? { tone: "warning" as const, text: validationError }
    : cloudError
    ? { tone: "warning" as const, text: cloudError }
    : feedback;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header / Account Banner */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
              <User className="h-6 w-6" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  {initialDisplayName.trim() || "Traveler Profile"}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    syncMode === "cloud"
                      ? "bg-teal-50 text-teal-800 ring-1 ring-teal-200"
                      : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5" />
                  {syncMode === "cloud"
                    ? "Cloud Synced (ym2_profiles)"
                    : "Local Demo Mode"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-stone-500 sm:text-sm">
                {authLoading || cloudLoading
                  ? "Loading account details..."
                  : userEmail
                  ? `Signed in as ${userEmail}`
                  : "Signed out — profile preferences are saved locally in this browser."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {userEmail ? (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                <LogIn className="h-4 w-4" />
                {supabaseConfigured ? "Sign In to Sync" : "View Sync Setup"}
              </Link>
            )}
          </div>
        </div>
      </section>

      {activeAlert && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium sm:text-sm ${
            activeAlert.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : activeAlert.tone === "warning"
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-sky-200 bg-sky-50 text-sky-900"
          }`}
        >
          {activeAlert.tone === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{activeAlert.text}</span>
        </div>
      )}

      {/* Main Grid: Editable Profile Form + Travel Summary */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-7"
        >
          <div>
            <h2 className="text-base font-bold text-stone-900 sm:text-lg">
              Traveler Preferences
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              {syncMode === "cloud"
                ? "Saved to your ym2_profiles record under Row-Level Security."
                : "Saved in your browser while in Local Demo Mode."}
            </p>
          </div>

          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-xs font-semibold text-stone-700"
            >
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              maxLength={80}
              disabled={cloudLoading}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter your display name"
              className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-stone-100"
            />
            <p className="mt-1 text-[11px] text-stone-500">
              {usingMetadataInitial
                ? "Pre-filled from your account metadata. Click Save Profile to store it in ym2_profiles."
                : "Optional display name shown in your profile (up to 80 characters)."}
            </p>
          </div>

          <div>
            <label
              htmlFor="profile-default-travelers"
              className="flex items-center gap-1.5 text-xs font-semibold text-stone-700"
            >
              <Users className="h-3.5 w-3.5 text-teal-700" />
              Default Traveler Count
            </label>
            <input
              id="profile-default-travelers"
              type="number"
              min={1}
              max={20}
              required
              disabled={cloudLoading}
              value={defaultTravelers}
              onChange={(e) => setDefaultTravelers(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-stone-100 sm:w-40"
            />
            <p className="mt-1 text-[11px] text-stone-500">
              New draft trips in the Trip Planner prefill with this group size
              (1–20).
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
            <span className="text-[11px] text-stone-500">
              {formattedUpdatedAt ? `Last updated: ${formattedUpdatedAt}` : ""}
            </span>
            <button
              type="submit"
              disabled={saving || cloudLoading}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>

        {/* Summary & Local Import */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-bold text-stone-900">
              Your Travel Data
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link
                href="/trips"
                className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 transition hover:border-teal-300"
              >
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>Saved Trips</span>
                  <MapPin className="h-4 w-4 text-teal-700" />
                </div>
                <p className="mt-2 text-2xl font-bold text-stone-900">
                  {tripsCount}
                </p>
              </Link>

              <Link
                href="/explore"
                className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 transition hover:border-teal-300"
              >
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>Saved Places</span>
                  <Bookmark className="h-4 w-4 text-teal-700" />
                </div>
                <p className="mt-2 text-2xl font-bold text-stone-900">
                  {savedPlacesCount}
                </p>
              </Link>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/journeys"
                className="inline-flex min-h-10 items-center justify-between rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              >
                <span>Open My Journeys timeline</span>
                <ArrowRight className="h-3.5 w-3.5 text-teal-700" />
              </Link>
              <Link
                href="/notifications"
                className="inline-flex min-h-10 items-center justify-between rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              >
                <span>Open Notifications center</span>
                <ArrowRight className="h-3.5 w-3.5 text-teal-700" />
              </Link>
              <Link
                href="/planner?mode=new"
                className="inline-flex min-h-10 items-center justify-between rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              >
                <span>Start a new trip with {initialDefaultTravelers} travelers</span>
                <ArrowRight className="h-3.5 w-3.5 text-teal-700" />
              </Link>
              <Link
                href="/safety"
                className="inline-flex min-h-10 items-center justify-between rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              >
                <span>Review travel safety tips</span>
                <ArrowRight className="h-3.5 w-3.5 text-teal-700" />
              </Link>
            </div>
          </div>

          {syncMode === "cloud" && (
            <LocalDataImportCard
              pendingLocalCount={pendingLocalCount}
              onImportTripsOnly={handleImport}
              importingTrips={importing}
            />
          )}
        </div>
      </div>

      {/* Travel Preferences (Synced when signed in & migration applied; Local fallback otherwise) */}
      <TravelPreferencesSection />
    </div>
  );
}

function LocalDataImportCard({
  pendingLocalCount,
  onImportTripsOnly,
  importingTrips,
}: {
  pendingLocalCount: number;
  onImportTripsOnly: () => Promise<unknown>;
  importingTrips: boolean;
}) {
  const {
    extraCloudTablesReady,
    extraCloudTablesNotice,
    pendingExtraImports,
    importLocalExtras,
  } = useYatraMate();

  const [importTrips, setImportTrips] = useState(pendingLocalCount > 0);
  const [importExpenses, setImportExpenses] = useState(true);
  const [importBookings, setImportBookings] = useState(false);
  const [importGuides, setImportGuides] = useState(true);
  const [importSafetyContacts, setImportSafetyContacts] = useState(false);
  const [importPreferences, setImportPreferences] = useState(false);
  const [importChecklist, setImportChecklist] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const hasAnyPending =
    pendingLocalCount > 0 || pendingExtraImports.totalSensitiveCount > 0;

  if (!extraCloudTablesReady) {
    return (
      <div className="space-y-3 rounded-3xl border border-amber-200 bg-amber-50/80 p-5 shadow-sm">
        <p className="text-sm font-bold text-amber-950">
          Browser Data &amp; Cloud Sync Status
        </p>
        {extraCloudTablesNotice && (
          <p className="text-xs text-amber-900">{extraCloudTablesNotice}</p>
        )}
        {pendingLocalCount > 0 && (
          <div className="border-t border-amber-200/80 pt-3">
            <p className="text-xs font-semibold text-amber-950">
              {pendingLocalCount} local{" "}
              {pendingLocalCount === 1 ? "trip" : "trips"} waiting in browser
            </p>
            <button
              type="button"
              disabled={importingTrips}
              onClick={() => void onImportTripsOnly()}
              className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-950 disabled:opacity-60"
            >
              <UploadCloud className="h-4 w-4" />
              {importingTrips ? "Importing..." : "Import Local Trips Only"}
            </button>
          </div>
        )}
      </div>
    );
  }

  const handleConfirmImport = async () => {
    setBusy(true);
    setResultMsg(null);
    const res = await importLocalExtras({
      importTrips,
      importExpenses,
      importBookings,
      importGuides,
      importSafetyContacts,
      importPreferences,
      importChecklist,
    });
    setBusy(false);
    setResultMsg(res.message);
  };

  return (
    <div className="rounded-3xl border border-amber-200 bg-amber-50/80 p-5 shadow-sm">
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-900" />
        <div>
          <p className="text-sm font-bold text-amber-950">
            Import Local Browser Data (User-Confirmed Only)
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-900">
            Local trips, expenses, booking references/PNRs, guide contacts, and
            emergency contacts stay only in this browser until you explicitly
            confirm importing them below. Imports use deterministic IDs and are
            safe to retry.
          </p>
        </div>
      </div>

      {!hasAnyPending && (
        <p className="mt-3 rounded-2xl bg-white/80 px-3 py-2 text-xs font-medium text-stone-700">
          All local trips, expenses, bookings, guide contacts, and emergency
          contacts in this browser have already been imported (or none exist).
        </p>
      )}

      <div className="mt-3 space-y-2 rounded-2xl border border-amber-200/80 bg-white/80 p-3 text-xs text-stone-800">
        {pendingLocalCount > 0 && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={importTrips}
              onChange={(e) => setImportTrips(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-teal-700"
            />
            <span>
              <strong>{pendingLocalCount}</strong> local{" "}
              {pendingLocalCount === 1 ? "trip" : "trips"} &amp; saved places
            </span>
          </label>
        )}

        {pendingExtraImports.expenses.length > 0 && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={importExpenses}
              onChange={(e) => setImportExpenses(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-teal-700"
            />
            <span>
              <strong>{pendingExtraImports.expenses.length}</strong> local trip{" "}
              {pendingExtraImports.expenses.length === 1
                ? "expense"
                : "expenses"}{" "}
              (requires linked trip in cloud)
            </span>
          </label>
        )}

        {pendingExtraImports.bookings.length > 0 && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={importBookings}
              onChange={(e) => setImportBookings(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-teal-700"
            />
            <span>
              <strong>{pendingExtraImports.bookings.length}</strong> booking /
              PNR {pendingExtraImports.bookings.length === 1 ? "note" : "notes"}{" "}
              <span className="font-semibold text-amber-900">(sensitive)</span>
            </span>
          </label>
        )}

        {pendingExtraImports.guides.length > 0 && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={importGuides}
              onChange={(e) => setImportGuides(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-teal-700"
            />
            <span>
              <strong>{pendingExtraImports.guides.length}</strong> guide / host{" "}
              {pendingExtraImports.guides.length === 1 ? "contact" : "contacts"}
            </span>
          </label>
        )}

        {pendingExtraImports.safetyContacts.length > 0 && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={importSafetyContacts}
              onChange={(e) => setImportSafetyContacts(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-teal-700"
            />
            <span>
              <strong>{pendingExtraImports.safetyContacts.length}</strong>{" "}
              personal emergency{" "}
              {pendingExtraImports.safetyContacts.length === 1
                ? "contact"
                : "contacts"}{" "}
              <span className="font-semibold text-amber-900">(sensitive)</span>
            </span>
          </label>
        )}

        <label className="flex items-center gap-2 border-t border-stone-200 pt-2">
          <input
            type="checkbox"
            checked={importPreferences}
            onChange={(e) => setImportPreferences(e.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-teal-700"
          />
          <span>Also import local Travel Preferences (checks for conflicts)</span>
        </label>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={importChecklist}
            onChange={(e) => setImportChecklist(e.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-teal-700"
          />
          <span>Also import local Safety Checklist state (checks for conflicts)</span>
        </label>
      </div>

      {resultMsg && (
        <p
          role="status"
          className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900"
        >
          {resultMsg}
        </p>
      )}

      <button
        type="button"
        disabled={
          busy ||
          (!importTrips &&
            !importExpenses &&
            !importBookings &&
            !importGuides &&
            !importSafetyContacts &&
            !importPreferences &&
            !importChecklist)
        }
        onClick={() => void handleConfirmImport()}
        className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-950 disabled:opacity-60"
      >
        <UploadCloud className="h-4 w-4" />
        {busy ? "Importing..." : "Confirm & Import Selected Data to Cloud"}
      </button>
    </div>
  );
}

const INTEREST_OPTIONS = [
  "Heritage & Forts",
  "Temples & Culture",
  "Local Food",
  "Nature & Ghats",
  "Markets & Crafts",
];

function TravelPreferencesSection() {
  const {
    travelPreferences: storedPrefs,
    extraStorageScope,
    extraCloudTablesNotice,
    travelPreferencesConflict,
    syncMode,
    saveTravelPreferences,
    resolveTravelPreferencesConflict,
  } = useYatraMate();
  const [savedBanner, setSavedBanner] = useState<{
    tone: "success" | "warning";
    text: string;
  } | null>(null);

  return (
    <TravelPreferencesForm
      key={`${extraStorageScope}-${storedPrefs.updatedAt}`}
      initial={storedPrefs}
      extraStorageScope={extraStorageScope}
      extraCloudTablesNotice={syncMode === "cloud" ? extraCloudTablesNotice : null}
      conflict={travelPreferencesConflict}
      savedBanner={savedBanner}
      onSave={async (draft) => {
        const res = await saveTravelPreferences(draft);
        setSavedBanner({
          tone: res.ok ? "success" : "warning",
          text: res.message,
        });
      }}
      onResolveConflict={async (choice) => {
        const res = await resolveTravelPreferencesConflict(choice);
        setSavedBanner({
          tone: res.ok ? "success" : "warning",
          text: res.message,
        });
      }}
    />
  );
}

function TravelPreferencesForm({
  initial,
  extraStorageScope,
  extraCloudTablesNotice,
  conflict,
  savedBanner,
  onSave,
  onResolveConflict,
}: {
  initial: LocalTravelPreferences;
  extraStorageScope: ReturnType<typeof useYatraMate>["extraStorageScope"];
  extraCloudTablesNotice: string | null;
  conflict: ReturnType<typeof useYatraMate>["travelPreferencesConflict"];
  savedBanner: { tone: "success" | "warning"; text: string } | null;
  onSave: (draft: Omit<LocalTravelPreferences, "updatedAt">) => Promise<void>;
  onResolveConflict: (choice: "use_cloud" | "overwrite_cloud") => Promise<void>;
}) {
  const [travelStyle, setTravelStyle] = useState<TravelStyle>(initial.travelStyle);
  const [budgetPreference, setBudgetPreference] = useState<BudgetTier>(
    initial.budgetPreference
  );
  const [foodPreference, setFoodPreference] = useState<FoodPreference>(
    initial.foodPreference
  );
  const [interests, setInterests] = useState<string[]>(initial.interests);
  const [saving, setSaving] = useState(false);

  const toggleInterest = (label: string) => {
    setInterests((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSave({
      travelStyle,
      budgetPreference,
      foodPreference,
      interests,
    });
    setSaving(false);
  };

  return (
    <form
      onSubmit={(e) => void handleSavePrefs(e)}
      className="space-y-5 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Travel Preferences
              </h2>
              <StorageScopeBadge scope={extraStorageScope} />
            </div>
            <p className="mt-0.5 text-xs text-stone-500">
              {extraStorageScope === "cloud"
                ? "Synced to your signed-in Supabase account with conflict protection."
                : "Stored locally in this browser only until cloud sync is enabled."}
            </p>
          </div>
        </div>
      </div>

      {extraCloudTablesNotice && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
          {extraCloudTablesNotice}
        </p>
      )}

      {conflict && (
        <div
          role="alert"
          className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950"
        >
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-800" />
            <span>Preference Sync Conflict Detected</span>
          </div>
          <p>{conflict.message}</p>
          <p className="text-[11px] text-amber-900">
            Cloud version: {conflict.latestValue.travelStyle} pace ·{" "}
            {conflict.latestValue.budgetPreference} ·{" "}
            {conflict.latestValue.foodPreference}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => void onResolveConflict("use_cloud")}
              className="inline-flex min-h-8 items-center rounded-xl bg-stone-900 px-3 py-1.5 font-semibold text-white hover:bg-stone-800"
            >
              Load Latest Cloud Preferences
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void onResolveConflict("overwrite_cloud")}
              className="inline-flex min-h-8 items-center rounded-xl border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-100"
            >
              Overwrite Cloud with My Changes
            </button>
          </div>
        </div>
      )}

      {savedBanner && !conflict && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-medium ${
            savedBanner.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedBanner.text}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="pref-travel-style"
            className="block text-xs font-semibold text-stone-700"
          >
            Travel Style
          </label>
          <select
            id="pref-travel-style"
            value={travelStyle}
            onChange={(e) => setTravelStyle(e.target.value as TravelStyle)}
            className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900"
          >
            <option value="Relaxed">Relaxed (1–2 stops/day)</option>
            <option value="Balanced">Balanced (2–3 stops/day)</option>
            <option value="Packed">Packed (4+ stops/day)</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="pref-budget-tier"
            className="block text-xs font-semibold text-stone-700"
          >
            Budget Preference
          </label>
          <select
            id="pref-budget-tier"
            value={budgetPreference}
            onChange={(e) => setBudgetPreference(e.target.value as BudgetTier)}
            className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900"
          >
            <option value="Budget">Budget</option>
            <option value="Mid-Range">Mid-Range</option>
            <option value="Comfort">Comfort</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="pref-food"
            className="block text-xs font-semibold text-stone-700"
          >
            Food Preference
          </label>
          <select
            id="pref-food"
            value={foodPreference}
            onChange={(e) => setFoodPreference(e.target.value as FoodPreference)}
            className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900"
          >
            <option value="No Preference">No Preference</option>
            <option value="Vegetarian">Vegetarian</option>
            <option value="Vegan-Friendly">Vegan-Friendly</option>
            <option value="Local Mix">Local Mix</option>
          </select>
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold text-stone-700">Interests</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {INTEREST_OPTIONS.map((label) => {
            const active = interests.includes(label);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={active}
                onClick={() => toggleInterest(label)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-teal-700 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end border-t border-stone-100 pt-4">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-stone-900 px-5 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving
            ? "Saving..."
            : extraStorageScope === "cloud"
            ? "Save Preferences to Cloud"
            : "Save Local Preferences"}
        </button>
      </div>
    </form>
  );
}
