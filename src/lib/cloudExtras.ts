import type { SupabaseClient } from "@supabase/supabase-js";
import { deriveDeterministicTripUuid } from "@/lib/cloudTrips";
import { DEFAULT_LOCAL_TRAVEL_PREFERENCES } from "@/lib/storage";
import type {
  BookingRecordType,
  BudgetTier,
  CustomExpense,
  FoodPreference,
  LocalTravelPreferences,
  PersonalSafetyContact,
  PlaceCategory,
  TravelStyle,
  Trip,
  UserBookingRecord,
  UserGuideContact,
} from "@/types/travel";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DEFAULT_SAFETY_CHECKLIST_IDS = ["chk-id"];

interface SupabaseErrorLike {
  code?: string;
  message: string;
}

interface Ym2TravelPreferencesRow {
  user_id: string;
  travel_style: TravelStyle;
  budget_preference: BudgetTier;
  food_preference: FoodPreference;
  interests: string[];
  created_at: string;
  updated_at: string;
}

interface Ym2TripExpenseRow {
  id: string;
  user_id: string;
  trip_id: string;
  title: string;
  category: PlaceCategory;
  amount_inr: number | string;
  note: string;
  created_at: string;
  updated_at: string;
}

interface Ym2BookingRecordRow {
  id: string;
  user_id: string;
  trip_id: string | null;
  record_type: BookingRecordType;
  title: string;
  provider_name: string;
  reference_code: string;
  from_city: string;
  to_city: string;
  event_date: string;
  travelers: number;
  amount_inr: number | string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface Ym2GuideContactRow {
  id: string;
  user_id: string;
  trip_id: string | null;
  name: string;
  destination: string;
  contact_info: string;
  languages: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface Ym2SafetyStateRow {
  user_id: string;
  checklist_ids: string[];
  created_at: string;
  updated_at: string;
}

interface Ym2PersonalSafetyContactRow {
  id: string;
  user_id: string;
  label: string;
  contact_detail: string;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface FetchCloudExtrasResult {
  tablesReady: boolean;
  notice?: string;
  error?: string;
  preferences: {
    existsInCloud: boolean;
    value: LocalTravelPreferences;
    updatedAt: string | null;
  };
  expenses: CustomExpense[];
  bookings: UserBookingRecord[];
  guides: UserGuideContact[];
  safetyChecklist: {
    existsInCloud: boolean;
    checklistIds: string[];
    updatedAt: string | null;
  };
  personalSafetyContacts: PersonalSafetyContact[];
}

export interface OptimisticSaveResult<T> {
  ok: boolean;
  conflict?: boolean;
  value?: T;
  updatedAt?: string | null;
  latestValue?: T;
  latestUpdatedAt?: string | null;
  message: string;
}

export interface ImportExtrasInput {
  pendingTrips: Trip[];
  localTrips: Trip[];
  localSavedPlaceIds: string[];
  localExpenses: CustomExpense[];
  localBookings: UserBookingRecord[];
  localGuides: UserGuideContact[];
  localSafetyContacts: PersonalSafetyContact[];
  localPreferences?: LocalTravelPreferences;
  localChecklistIds?: string[];
  importTrips: boolean;
  importExpenses: boolean;
  importBookings: boolean;
  importGuides: boolean;
  importSafetyContacts: boolean;
  importPreferences: boolean;
  importChecklist: boolean;
  overwritePreferencesConflict?: boolean;
  overwriteChecklistConflict?: boolean;
}

export interface ImportExtrasResult {
  importedTrips: number;
  importedExpenses: number;
  importedBookings: number;
  importedGuides: number;
  importedSafetyContacts: number;
  skippedCount: number;
  deferredMissingTripCount: number;
  failedCount: number;
  importedTripLocalIds: string[];
  importedExpenseLocalIds: string[];
  importedBookingLocalIds: string[];
  importedGuideLocalIds: string[];
  importedSafetyContactLocalIds: string[];
  preferencesConflict?: {
    cloudValue: LocalTravelPreferences;
    cloudUpdatedAt: string;
  };
  checklistConflict?: {
    cloudChecklistIds: string[];
    cloudUpdatedAt: string;
  };
  message: string;
}

export function isMissingSyncTableError(err: SupabaseErrorLike | null | undefined): boolean {
  if (!err) return false;
  if (err.code === "PGRST205" || err.code === "42P01") return true;
  return (
    err.message.includes("schema cache") ||
    err.message.includes("does not exist")
  );
}

export function isUuid(value: string | undefined | null): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/**
 * Generates a deterministic RFC 4122 UUID from (kind, userId, localRecordId)
 * so retrying a user-confirmed local-to-cloud import never duplicates rows.
 */
export async function deriveDeterministicRecordUuid(
  kind: "expense" | "booking" | "guide" | "safety_contact",
  userId: string,
  localRecordId: string
): Promise<string> {
  const input = new TextEncoder().encode(
    `yatramate-v2:import:${kind}:${userId}:${localRecordId}`
  );
  const hashBuffer = await crypto.subtle.digest("SHA-256", input);
  const bytes = new Uint8Array(hashBuffer).slice(0, 16);

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Resolves a tripId (which may already be a cloud UUID or a local trip ID) to
 * the user's actual cloud ym2_trips UUID, verifying it belongs to the loaded set.
 */
export async function resolveCloudTripUuid(
  userId: string,
  tripId: string | undefined | null,
  cloudTripIds: Set<string>
): Promise<string | null> {
  const trimmed = tripId?.trim();
  if (!trimmed) return null;
  if (isUuid(trimmed) && cloudTripIds.has(trimmed)) {
    return trimmed;
  }
  const deterministic = await deriveDeterministicTripUuid(userId, trimmed);
  return cloudTripIds.has(deterministic) ? deterministic : null;
}

function rowToPreferences(row: Ym2TravelPreferencesRow): LocalTravelPreferences {
  return {
    travelStyle: row.travel_style,
    budgetPreference: row.budget_preference,
    foodPreference: row.food_preference,
    interests: Array.isArray(row.interests) ? row.interests : [],
    updatedAt: row.updated_at,
  };
}

function rowToExpense(row: Ym2TripExpenseRow): CustomExpense {
  return {
    id: row.id,
    tripId: row.trip_id,
    title: row.title,
    category: row.category,
    amountInr: Number(row.amount_inr) || 0,
    note: row.note ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToBooking(row: Ym2BookingRecordRow): UserBookingRecord {
  return {
    id: row.id,
    recordType: row.record_type,
    title: row.title,
    providerName: row.provider_name ?? "",
    referenceCode: row.reference_code ?? "",
    fromCity: row.from_city ?? "",
    toCity: row.to_city ?? "",
    eventDate: row.event_date,
    travelers: row.travelers ?? 1,
    amountInr: Number(row.amount_inr) || 0,
    tripId: row.trip_id ?? undefined,
    notes: row.notes ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToGuide(row: Ym2GuideContactRow): UserGuideContact {
  return {
    id: row.id,
    name: row.name,
    destination: row.destination,
    contactInfo: row.contact_info ?? "",
    languages: row.languages ?? "",
    tripId: row.trip_id ?? undefined,
    notes: row.notes ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToSafetyContact(
  row: Ym2PersonalSafetyContactRow
): PersonalSafetyContact {
  return {
    id: row.id,
    label: row.label,
    contactDetail: row.contact_detail,
    note: row.note ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchAllCloudExtras(
  supabase: SupabaseClient,
  userId: string
): Promise<FetchCloudExtrasResult> {
  const [
    prefsRes,
    expensesRes,
    bookingsRes,
    guidesRes,
    safetyStateRes,
    safetyContactsRes,
  ] = await Promise.all([
    supabase
      .from("ym2_travel_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("ym2_trip_expenses")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("ym2_booking_records")
      .select("*")
      .order("event_date", { ascending: true }),
    supabase
      .from("ym2_guide_contacts")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("ym2_safety_state")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("ym2_personal_safety_contacts")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  const errors = [
    prefsRes.error,
    expensesRes.error,
    bookingsRes.error,
    guidesRes.error,
    safetyStateRes.error,
    safetyContactsRes.error,
  ].filter(Boolean);

  if (errors.some((e) => isMissingSyncTableError(e))) {
    return {
      tablesReady: false,
      notice:
        "Cloud sync tables from draft_ym2_sync_migration.sql are not applied in Supabase yet. Travel preferences, expenses, bookings, guide contacts, checklist, and emergency contacts remain stored in this browser.",
      preferences: {
        existsInCloud: false,
        value: DEFAULT_LOCAL_TRAVEL_PREFERENCES,
        updatedAt: null,
      },
      expenses: [],
      bookings: [],
      guides: [],
      safetyChecklist: {
        existsInCloud: false,
        checklistIds: DEFAULT_SAFETY_CHECKLIST_IDS,
        updatedAt: null,
      },
      personalSafetyContacts: [],
    };
  }

  const firstError = errors[0]?.message;

  const prefRow = prefsRes.data as Ym2TravelPreferencesRow | null;
  const safetyRow = safetyStateRes.data as Ym2SafetyStateRow | null;

  return {
    tablesReady: true,
    error: firstError,
    preferences: prefRow
      ? {
          existsInCloud: true,
          value: rowToPreferences(prefRow),
          updatedAt: prefRow.updated_at,
        }
      : {
          existsInCloud: false,
          value: DEFAULT_LOCAL_TRAVEL_PREFERENCES,
          updatedAt: null,
        },
    expenses: ((expensesRes.data ?? []) as Ym2TripExpenseRow[]).map(rowToExpense),
    bookings: ((bookingsRes.data ?? []) as Ym2BookingRecordRow[]).map(rowToBooking),
    guides: ((guidesRes.data ?? []) as Ym2GuideContactRow[]).map(rowToGuide),
    safetyChecklist: safetyRow
      ? {
          existsInCloud: true,
          checklistIds: Array.isArray(safetyRow.checklist_ids)
            ? safetyRow.checklist_ids
            : DEFAULT_SAFETY_CHECKLIST_IDS,
          updatedAt: safetyRow.updated_at,
        }
      : {
          existsInCloud: false,
          checklistIds: DEFAULT_SAFETY_CHECKLIST_IDS,
          updatedAt: null,
        },
    personalSafetyContacts: (
      (safetyContactsRes.data ?? []) as Ym2PersonalSafetyContactRow[]
    ).map(rowToSafetyContact),
  };
}

export async function saveCloudTravelPreferences(
  supabase: SupabaseClient,
  userId: string,
  input: Omit<LocalTravelPreferences, "updatedAt">,
  expectedUpdatedAt: string | null,
  forceOverwrite = false
): Promise<OptimisticSaveResult<LocalTravelPreferences>> {
  const payload = {
    travel_style: input.travelStyle,
    budget_preference: input.budgetPreference,
    food_preference: input.foodPreference,
    interests: input.interests.slice(0, 20),
  };

  if (expectedUpdatedAt === null) {
    const { data, error } = await supabase
      .from("ym2_travel_preferences")
      .insert({ user_id: userId, ...payload })
      .select("*")
      .single();

    if (!error && data) {
      const row = data as Ym2TravelPreferencesRow;
      return {
        ok: true,
        value: rowToPreferences(row),
        updatedAt: row.updated_at,
        message: "Saved travel preferences to your signed-in account.",
      };
    }

    if (error?.code === "23505") {
      const { data: latest } = await supabase
        .from("ym2_travel_preferences")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();

      if (latest) {
        const latestRow = latest as Ym2TravelPreferencesRow;
        if (forceOverwrite) {
          return saveCloudTravelPreferences(
            supabase,
            userId,
            input,
            latestRow.updated_at,
            false
          );
        }
        return {
          ok: false,
          conflict: true,
          latestValue: rowToPreferences(latestRow),
          latestUpdatedAt: latestRow.updated_at,
          message:
            "Preferences were already saved from another device or tab. Choose whether to load the cloud version or overwrite it with your edits.",
        };
      }
    }

    return {
      ok: false,
      message: error?.message ?? "Failed to save cloud travel preferences.",
    };
  }

  const { data, error } = await supabase
    .from("ym2_travel_preferences")
    .update(payload)
    .eq("user_id", userId)
    .eq("updated_at", expectedUpdatedAt)
    .select("*")
    .maybeSingle();

  if (error) {
    return { ok: false, message: error.message };
  }

  if (!data) {
    const { data: latest } = await supabase
      .from("ym2_travel_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (latest) {
      const latestRow = latest as Ym2TravelPreferencesRow;
      if (forceOverwrite) {
        return saveCloudTravelPreferences(
          supabase,
          userId,
          input,
          latestRow.updated_at,
          false
        );
      }
      return {
        ok: false,
        conflict: true,
        latestValue: rowToPreferences(latestRow),
        latestUpdatedAt: latestRow.updated_at,
        message:
          "Travel preferences changed on another device since you opened this page. Load the latest cloud version or confirm overwrite.",
      };
    }

    if (forceOverwrite) {
      return saveCloudTravelPreferences(supabase, userId, input, null, false);
    }

    return {
      ok: false,
      conflict: true,
      latestValue: DEFAULT_LOCAL_TRAVEL_PREFERENCES,
      latestUpdatedAt: null,
      message:
        "Cloud travel preferences were reset or removed on another device. Choose whether to save your edits as a new cloud record or reload.",
    };
  }

  const row = data as Ym2TravelPreferencesRow;
  return {
    ok: true,
    value: rowToPreferences(row),
    updatedAt: row.updated_at,
    message: "Updated travel preferences in your signed-in account.",
  };
}

export async function saveCloudSafetyChecklist(
  supabase: SupabaseClient,
  userId: string,
  checklistIds: string[],
  expectedUpdatedAt: string | null,
  forceOverwrite = false
): Promise<OptimisticSaveResult<string[]>> {
  const cleanIds = Array.from(new Set(checklistIds)).slice(0, 30);

  if (expectedUpdatedAt === null) {
    const { data, error } = await supabase
      .from("ym2_safety_state")
      .insert({ user_id: userId, checklist_ids: cleanIds })
      .select("*")
      .single();

    if (!error && data) {
      const row = data as Ym2SafetyStateRow;
      return {
        ok: true,
        value: row.checklist_ids,
        updatedAt: row.updated_at,
        message: "Saved safety checklist to your signed-in account.",
      };
    }

    if (error?.code === "23505") {
      const { data: latest } = await supabase
        .from("ym2_safety_state")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();

      if (latest) {
        const latestRow = latest as Ym2SafetyStateRow;
        if (forceOverwrite) {
          return saveCloudSafetyChecklist(
            supabase,
            userId,
            cleanIds,
            latestRow.updated_at,
            false
          );
        }
        return {
          ok: false,
          conflict: true,
          latestValue: latestRow.checklist_ids,
          latestUpdatedAt: latestRow.updated_at,
          message:
            "Your safety checklist was already updated from another device. Choose whether to load the latest cloud checklist or overwrite it with yours.",
        };
      }
    }

    return {
      ok: false,
      message: error?.message ?? "Failed to save cloud safety checklist.",
    };
  }

  const { data, error } = await supabase
    .from("ym2_safety_state")
    .update({ checklist_ids: cleanIds })
    .eq("user_id", userId)
    .eq("updated_at", expectedUpdatedAt)
    .select("*")
    .maybeSingle();

  if (error) {
    return { ok: false, message: error.message };
  }

  if (!data) {
    const { data: latest } = await supabase
      .from("ym2_safety_state")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (latest) {
      const latestRow = latest as Ym2SafetyStateRow;
      if (forceOverwrite) {
        return saveCloudSafetyChecklist(
          supabase,
          userId,
          cleanIds,
          latestRow.updated_at,
          false
        );
      }
      return {
        ok: false,
        conflict: true,
        latestValue: latestRow.checklist_ids,
        latestUpdatedAt: latestRow.updated_at,
        message:
          "Your safety checklist changed on another device. Choose whether to load the latest cloud checklist or keep your version.",
      };
    }

    if (forceOverwrite) {
      return saveCloudSafetyChecklist(supabase, userId, cleanIds, null, false);
    }

    return {
      ok: false,
      conflict: true,
      latestValue: DEFAULT_SAFETY_CHECKLIST_IDS,
      latestUpdatedAt: null,
      message:
        "Your cloud safety checklist was reset on another device. Reload or confirm saving your version.",
    };
  }

  const row = data as Ym2SafetyStateRow;
  return {
    ok: true,
    value: row.checklist_ids,
    updatedAt: row.updated_at,
    message: "Synced safety checklist change.",
  };
}

export async function upsertCloudExpense(
  supabase: SupabaseClient,
  userId: string,
  cloudTripIds: Set<string>,
  input: {
    id?: string;
    tripId: string;
    title: string;
    category: PlaceCategory;
    amountInr: number;
    note: string;
  }
): Promise<{ ok: boolean; expense?: CustomExpense; message: string }> {
  const title = input.title.trim().slice(0, 160);
  if (!title) {
    return { ok: false, message: "Enter an expense title before saving." };
  }
  if (!Number.isFinite(input.amountInr) || input.amountInr <= 0) {
    return { ok: false, message: "Expense amount must be greater than 0." };
  }

  const resolvedTripId = await resolveCloudTripUuid(
    userId,
    input.tripId,
    cloudTripIds
  );
  if (!resolvedTripId) {
    return {
      ok: false,
      message:
        "Linked trip is not in your cloud account yet. Save or import the trip first.",
    };
  }

  const payload = {
    trip_id: resolvedTripId,
    title,
    category: input.category,
    amount_inr: Math.round(input.amountInr * 100) / 100,
    note: input.note.trim().slice(0, 1000),
  };

  if (input.id && isUuid(input.id)) {
    const { data, error } = await supabase
      .from("ym2_trip_expenses")
      .update(payload)
      .eq("id", input.id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) return { ok: false, message: error.message };
    return {
      ok: true,
      expense: rowToExpense(data as Ym2TripExpenseRow),
      message: `Updated "${title}" in your cloud account.`,
    };
  }

  const { data, error } = await supabase
    .from("ym2_trip_expenses")
    .insert({ user_id: userId, ...payload })
    .select("*")
    .single();

  if (error) return { ok: false, message: error.message };
  return {
    ok: true,
    expense: rowToExpense(data as Ym2TripExpenseRow),
    message: `Saved "${title}" to your cloud account.`,
  };
}

export async function deleteCloudExpense(
  supabase: SupabaseClient,
  userId: string,
  expenseId: string
): Promise<{ ok: boolean; message: string }> {
  const { error } = await supabase
    .from("ym2_trip_expenses")
    .delete()
    .eq("id", expenseId)
    .eq("user_id", userId);

  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Deleted expense from your cloud account." };
}

export async function upsertCloudBookingRecord(
  supabase: SupabaseClient,
  userId: string,
  cloudTripIds: Set<string>,
  input: Omit<UserBookingRecord, "id" | "createdAt" | "updatedAt"> & {
    id?: string;
  }
): Promise<{ ok: boolean; record?: UserBookingRecord; message: string }> {
  const title = input.title.trim().slice(0, 200);
  if (!title) {
    return { ok: false, message: "Enter a booking title before saving." };
  }

  const resolvedTripId = input.tripId
    ? await resolveCloudTripUuid(userId, input.tripId, cloudTripIds)
    : null;
  if (input.tripId && !resolvedTripId) {
    return {
      ok: false,
      message:
        "Selected trip is not in your cloud account yet. Clear the trip link or import the trip first.",
    };
  }

  const payload = {
    trip_id: resolvedTripId,
    record_type: input.recordType,
    title,
    provider_name: input.providerName.trim().slice(0, 160),
    reference_code: input.referenceCode.trim().slice(0, 120),
    from_city: input.fromCity.trim().slice(0, 120),
    to_city: input.toCity.trim().slice(0, 120),
    event_date: input.eventDate,
    travelers: Math.min(20, Math.max(1, Math.floor(input.travelers || 1))),
    amount_inr: Math.max(0, Math.round((input.amountInr || 0) * 100) / 100),
    notes: input.notes.trim().slice(0, 2000),
  };

  if (input.id && isUuid(input.id)) {
    const { data, error } = await supabase
      .from("ym2_booking_records")
      .update(payload)
      .eq("id", input.id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) return { ok: false, message: error.message };
    return {
      ok: true,
      record: rowToBooking(data as Ym2BookingRecordRow),
      message: `Updated booking note "${title}" in your cloud account.`,
    };
  }

  const { data, error } = await supabase
    .from("ym2_booking_records")
    .insert({ user_id: userId, ...payload })
    .select("*")
    .single();

  if (error) return { ok: false, message: error.message };
  return {
    ok: true,
    record: rowToBooking(data as Ym2BookingRecordRow),
    message: `Saved booking note "${title}" to your cloud account. YatraMate does not purchase tickets or verify PNR status.`,
  };
}

export async function deleteCloudBookingRecord(
  supabase: SupabaseClient,
  userId: string,
  recordId: string
): Promise<{ ok: boolean; message: string }> {
  const { error } = await supabase
    .from("ym2_booking_records")
    .delete()
    .eq("id", recordId)
    .eq("user_id", userId);

  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Removed booking note from your cloud account." };
}

export async function upsertCloudGuideContact(
  supabase: SupabaseClient,
  userId: string,
  cloudTripIds: Set<string>,
  input: Omit<UserGuideContact, "id" | "createdAt" | "updatedAt"> & {
    id?: string;
  }
): Promise<{ ok: boolean; contact?: UserGuideContact; message: string }> {
  const name = input.name.trim().slice(0, 160);
  const destination = input.destination.trim().slice(0, 160);
  if (!name || !destination) {
    return {
      ok: false,
      message: "Enter both a guide/host name and destination before saving.",
    };
  }

  const resolvedTripId = input.tripId
    ? await resolveCloudTripUuid(userId, input.tripId, cloudTripIds)
    : null;
  if (input.tripId && !resolvedTripId) {
    return {
      ok: false,
      message:
        "Selected trip is not in your cloud account yet. Clear the trip link or import the trip first.",
    };
  }

  const payload = {
    trip_id: resolvedTripId,
    name,
    destination,
    contact_info: input.contactInfo.trim().slice(0, 240),
    languages: input.languages.trim().slice(0, 160),
    notes: input.notes.trim().slice(0, 2000),
  };

  if (input.id && isUuid(input.id)) {
    const { data, error } = await supabase
      .from("ym2_guide_contacts")
      .update(payload)
      .eq("id", input.id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) return { ok: false, message: error.message };
    return {
      ok: true,
      contact: rowToGuide(data as Ym2GuideContactRow),
      message: `Updated guide/host contact "${name}" in your cloud account.`,
    };
  }

  const { data, error } = await supabase
    .from("ym2_guide_contacts")
    .insert({ user_id: userId, ...payload })
    .select("*")
    .single();

  if (error) return { ok: false, message: error.message };
  return {
    ok: true,
    contact: rowToGuide(data as Ym2GuideContactRow),
    message: `Saved contact "${name}" to your cloud account. YatraMate does not verify guides.`,
  };
}

export async function deleteCloudGuideContact(
  supabase: SupabaseClient,
  userId: string,
  contactId: string
): Promise<{ ok: boolean; message: string }> {
  const { error } = await supabase
    .from("ym2_guide_contacts")
    .delete()
    .eq("id", contactId)
    .eq("user_id", userId);

  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Removed guide contact from your cloud account." };
}

export async function upsertCloudPersonalSafetyContact(
  supabase: SupabaseClient,
  userId: string,
  input: Omit<PersonalSafetyContact, "id" | "createdAt" | "updatedAt"> & {
    id?: string;
  }
): Promise<{ ok: boolean; contact?: PersonalSafetyContact; message: string }> {
  const label = input.label.trim().slice(0, 120);
  const contactDetail = input.contactDetail.trim().slice(0, 200);
  if (!label || !contactDetail) {
    return {
      ok: false,
      message: "Enter both a contact name/role and phone or detail.",
    };
  }

  const payload = {
    label,
    contact_detail: contactDetail,
    note: input.note.trim().slice(0, 500),
  };

  if (input.id && isUuid(input.id)) {
    const { data, error } = await supabase
      .from("ym2_personal_safety_contacts")
      .update(payload)
      .eq("id", input.id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) return { ok: false, message: error.message };
    return {
      ok: true,
      contact: rowToSafetyContact(data as Ym2PersonalSafetyContactRow),
      message: `Updated personal emergency contact "${label}" in your cloud account.`,
    };
  }

  const { data, error } = await supabase
    .from("ym2_personal_safety_contacts")
    .insert({ user_id: userId, ...payload })
    .select("*")
    .single();

  if (error) return { ok: false, message: error.message };
  return {
    ok: true,
    contact: rowToSafetyContact(data as Ym2PersonalSafetyContactRow),
    message: `Saved personal emergency contact "${label}" privately to your cloud account.`,
  };
}

export async function deleteCloudPersonalSafetyContact(
  supabase: SupabaseClient,
  userId: string,
  contactId: string
): Promise<{ ok: boolean; message: string }> {
  const { error } = await supabase
    .from("ym2_personal_safety_contacts")
    .delete()
    .eq("id", contactId)
    .eq("user_id", userId);

  if (error) return { ok: false, message: error.message };
  return {
    ok: true,
    message: "Removed personal emergency contact from your cloud account.",
  };
}

export async function importLocalExtrasToCloud(
  supabase: SupabaseClient,
  userId: string,
  input: ImportExtrasInput,
  importTripsFn: () => Promise<{ importedLocalIds: string[]; failedCount: number }>
): Promise<ImportExtrasResult> {
  let importedTrips = 0;
  let failedCount = 0;
  let skippedCount = 0;
  let deferredMissingTripCount = 0;
  let importedTripLocalIds: string[] = [];

  if (input.importTrips && input.pendingTrips.length > 0) {
    const tripRes = await importTripsFn();
    importedTripLocalIds = tripRes.importedLocalIds;
    importedTrips = tripRes.importedLocalIds.length;
    failedCount += tripRes.failedCount;
  }

  // Always refresh the authoritative cloud trip UUID set before mapping linked records
  const { data: tripRows, error: tripFetchError } = await supabase
    .from("ym2_trips")
    .select("id")
    .eq("user_id", userId);

  if (tripFetchError) {
    return {
      importedTrips,
      importedExpenses: 0,
      importedBookings: 0,
      importedGuides: 0,
      importedSafetyContacts: 0,
      skippedCount,
      deferredMissingTripCount: 0,
      failedCount: failedCount + 1,
      importedTripLocalIds,
      importedExpenseLocalIds: [],
      importedBookingLocalIds: [],
      importedGuideLocalIds: [],
      importedSafetyContactLocalIds: [],
      message: `Could not verify cloud trips before importing linked records: ${tripFetchError.message}`,
    };
  }

  const cloudTripIds = new Set(
    ((tripRows ?? []) as Array<{ id: string }>).map((r) => r.id)
  );
  const localTripIds = new Set(input.localTrips.map((t) => t.id));

  const importedExpenseLocalIds: string[] = [];
  const importedBookingLocalIds: string[] = [];
  const importedGuideLocalIds: string[] = [];
  const importedSafetyContactLocalIds: string[] = [];

  let importedExpenses = 0;
  let importedBookings = 0;
  let importedGuides = 0;
  let importedSafetyContacts = 0;

  if (input.importExpenses && input.localExpenses.length > 0) {
    const { data: existingExpRows } = await supabase
      .from("ym2_trip_expenses")
      .select("id");
    const existingIds = new Set(
      ((existingExpRows ?? []) as Array<{ id: string }>).map((r) => r.id)
    );

    for (const exp of input.localExpenses) {
      const resolvedTripId = await resolveCloudTripUuid(
        userId,
        exp.tripId,
        cloudTripIds
      );
      if (!resolvedTripId) {
        deferredMissingTripCount += 1;
        continue;
      }

      const cloudId = await deriveDeterministicRecordUuid(
        "expense",
        userId,
        exp.id
      );
      if (existingIds.has(cloudId)) {
        skippedCount += 1;
        importedExpenseLocalIds.push(exp.id);
        continue;
      }

      const { error } = await supabase.from("ym2_trip_expenses").insert({
        id: cloudId,
        user_id: userId,
        trip_id: resolvedTripId,
        title: exp.title.trim().slice(0, 160),
        category: exp.category,
        amount_inr: Math.max(0.01, Math.round(exp.amountInr * 100) / 100),
        note: exp.note.trim().slice(0, 1000),
      });

      if (!error) {
        importedExpenses += 1;
        existingIds.add(cloudId);
        importedExpenseLocalIds.push(exp.id);
      } else if (error.code === "23505") {
        skippedCount += 1;
        existingIds.add(cloudId);
        importedExpenseLocalIds.push(exp.id);
      } else {
        failedCount += 1;
      }
    }
  }

  if (input.importBookings && input.localBookings.length > 0) {
    const { data: existingBookingRows } = await supabase
      .from("ym2_booking_records")
      .select("id");
    const existingIds = new Set(
      ((existingBookingRows ?? []) as Array<{ id: string }>).map((r) => r.id)
    );

    for (const rec of input.localBookings) {
      let resolvedTripId: string | null = null;
      if (rec.tripId) {
        resolvedTripId = await resolveCloudTripUuid(
          userId,
          rec.tripId,
          cloudTripIds
        );
        if (!resolvedTripId && localTripIds.has(rec.tripId)) {
          deferredMissingTripCount += 1;
          continue;
        }
      }

      const cloudId = await deriveDeterministicRecordUuid(
        "booking",
        userId,
        rec.id
      );
      if (existingIds.has(cloudId)) {
        skippedCount += 1;
        importedBookingLocalIds.push(rec.id);
        continue;
      }

      const { error } = await supabase.from("ym2_booking_records").insert({
        id: cloudId,
        user_id: userId,
        trip_id: resolvedTripId,
        record_type: rec.recordType,
        title: rec.title.trim().slice(0, 200),
        provider_name: rec.providerName.trim().slice(0, 160),
        reference_code: rec.referenceCode.trim().slice(0, 120),
        from_city: rec.fromCity.trim().slice(0, 120),
        to_city: rec.toCity.trim().slice(0, 120),
        event_date: rec.eventDate,
        travelers: Math.min(20, Math.max(1, Math.floor(rec.travelers || 1))),
        amount_inr: Math.max(0, Math.round((rec.amountInr || 0) * 100) / 100),
        notes: rec.notes.trim().slice(0, 2000),
      });

      if (!error) {
        importedBookings += 1;
        existingIds.add(cloudId);
        importedBookingLocalIds.push(rec.id);
      } else if (error.code === "23505") {
        skippedCount += 1;
        existingIds.add(cloudId);
        importedBookingLocalIds.push(rec.id);
      } else {
        failedCount += 1;
      }
    }
  }

  if (input.importGuides && input.localGuides.length > 0) {
    const { data: existingGuideRows } = await supabase
      .from("ym2_guide_contacts")
      .select("id");
    const existingIds = new Set(
      ((existingGuideRows ?? []) as Array<{ id: string }>).map((r) => r.id)
    );

    for (const contact of input.localGuides) {
      let resolvedTripId: string | null = null;
      if (contact.tripId) {
        resolvedTripId = await resolveCloudTripUuid(
          userId,
          contact.tripId,
          cloudTripIds
        );
        if (!resolvedTripId && localTripIds.has(contact.tripId)) {
          deferredMissingTripCount += 1;
          continue;
        }
      }

      const cloudId = await deriveDeterministicRecordUuid(
        "guide",
        userId,
        contact.id
      );
      if (existingIds.has(cloudId)) {
        skippedCount += 1;
        importedGuideLocalIds.push(contact.id);
        continue;
      }

      const { error } = await supabase.from("ym2_guide_contacts").insert({
        id: cloudId,
        user_id: userId,
        trip_id: resolvedTripId,
        name: contact.name.trim().slice(0, 160),
        destination: contact.destination.trim().slice(0, 160),
        contact_info: contact.contactInfo.trim().slice(0, 240),
        languages: contact.languages.trim().slice(0, 160),
        notes: contact.notes.trim().slice(0, 2000),
      });

      if (!error) {
        importedGuides += 1;
        existingIds.add(cloudId);
        importedGuideLocalIds.push(contact.id);
      } else if (error.code === "23505") {
        skippedCount += 1;
        existingIds.add(cloudId);
        importedGuideLocalIds.push(contact.id);
      } else {
        failedCount += 1;
      }
    }
  }

  if (input.importSafetyContacts && input.localSafetyContacts.length > 0) {
    const { data: existingContactRows } = await supabase
      .from("ym2_personal_safety_contacts")
      .select("id");
    const existingIds = new Set(
      ((existingContactRows ?? []) as Array<{ id: string }>).map((r) => r.id)
    );

    for (const contact of input.localSafetyContacts) {
      const cloudId = await deriveDeterministicRecordUuid(
        "safety_contact",
        userId,
        contact.id
      );
      if (existingIds.has(cloudId)) {
        skippedCount += 1;
        importedSafetyContactLocalIds.push(contact.id);
        continue;
      }

      const { error } = await supabase
        .from("ym2_personal_safety_contacts")
        .insert({
          id: cloudId,
          user_id: userId,
          label: contact.label.trim().slice(0, 120),
          contact_detail: contact.contactDetail.trim().slice(0, 200),
          note: contact.note.trim().slice(0, 500),
        });

      if (!error) {
        importedSafetyContacts += 1;
        existingIds.add(cloudId);
        importedSafetyContactLocalIds.push(contact.id);
      } else if (error.code === "23505") {
        skippedCount += 1;
        existingIds.add(cloudId);
        importedSafetyContactLocalIds.push(contact.id);
      } else {
        failedCount += 1;
      }
    }
  }

  let preferencesConflict: ImportExtrasResult["preferencesConflict"];
  if (input.importPreferences && input.localPreferences) {
    const prefRes = await saveCloudTravelPreferences(
      supabase,
      userId,
      {
        travelStyle: input.localPreferences.travelStyle,
        budgetPreference: input.localPreferences.budgetPreference,
        foodPreference: input.localPreferences.foodPreference,
        interests: input.localPreferences.interests,
      },
      null,
      Boolean(input.overwritePreferencesConflict)
    );
    if (prefRes.conflict && prefRes.latestValue && prefRes.latestUpdatedAt) {
      preferencesConflict = {
        cloudValue: prefRes.latestValue,
        cloudUpdatedAt: prefRes.latestUpdatedAt,
      };
    } else if (!prefRes.ok) {
      failedCount += 1;
    }
  }

  let checklistConflict: ImportExtrasResult["checklistConflict"];
  if (input.importChecklist && input.localChecklistIds) {
    const chkRes = await saveCloudSafetyChecklist(
      supabase,
      userId,
      input.localChecklistIds,
      null,
      Boolean(input.overwriteChecklistConflict)
    );
    if (chkRes.conflict && chkRes.latestValue && chkRes.latestUpdatedAt) {
      checklistConflict = {
        cloudChecklistIds: chkRes.latestValue,
        cloudUpdatedAt: chkRes.latestUpdatedAt,
      };
    } else if (!chkRes.ok) {
      failedCount += 1;
    }
  }

  const totalImported =
    importedTrips +
    importedExpenses +
    importedBookings +
    importedGuides +
    importedSafetyContacts;

  const summary: string[] = [];
  if (totalImported > 0) {
    summary.push(`Imported ${totalImported} local records to your cloud account`);
  }
  if (skippedCount > 0) {
    summary.push(`${skippedCount} already in cloud`);
  }
  if (deferredMissingTripCount > 0) {
    summary.push(
      `${deferredMissingTripCount} waiting on linked local trips (import trips first, then retry)`
    );
  }
  if (preferencesConflict || checklistConflict) {
    summary.push("cloud preference/checklist conflict needs your choice");
  }
  if (failedCount > 0) {
    summary.push(`${failedCount} failed (safe to retry)`);
  }

  return {
    importedTrips,
    importedExpenses,
    importedBookings,
    importedGuides,
    importedSafetyContacts,
    skippedCount,
    deferredMissingTripCount,
    failedCount,
    importedTripLocalIds,
    importedExpenseLocalIds,
    importedBookingLocalIds,
    importedGuideLocalIds,
    importedSafetyContactLocalIds,
    preferencesConflict,
    checklistConflict,
    message:
      summary.length > 0
        ? `${summary.join(" · ")}.`
        : "No new local records needed importing.",
  };
}
