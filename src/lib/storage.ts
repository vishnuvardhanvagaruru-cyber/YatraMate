import { INITIAL_MOCK_TRIPS } from "@/data/mockData";
import { DEFAULT_USER_PROFILE } from "@/lib/cloudProfile";
import { validateAndNormalizeTrip } from "@/lib/validation";
import type {
  CustomExpense,
  LocalTravelPreferences,
  PersonalSafetyContact,
  Trip,
  UserBookingRecord,
  UserGuideContact,
  UserProfile,
} from "@/types/travel";

const TRIPS_STORAGE_KEY = "yatramate_v2_trips";
const SAVED_PLACES_STORAGE_KEY = "yatramate_v2_saved_place_ids";
const DEMO_PROFILE_STORAGE_KEY = "yatramate_v2_demo_profile";
const CUSTOM_EXPENSES_STORAGE_KEY = "yatramate_v2_custom_expenses";
const TRAVEL_PREFS_STORAGE_KEY = "yatramate_v2_local_travel_preferences";
const DISMISSED_NOTIF_STORAGE_KEY = "yatramate_v2_dismissed_notifications";
const SAFETY_CHECKLIST_STORAGE_KEY = "yatramate_v2_safety_checklist";
const PERSONAL_SAFETY_CONTACTS_STORAGE_KEY = "yatramate_v2_personal_safety_contacts";
const USER_BOOKING_RECORDS_STORAGE_KEY = "yatramate_v2_user_booking_records";
const USER_GUIDE_CONTACTS_STORAGE_KEY = "yatramate_v2_user_guide_contacts";
const IMPORTED_MAP_PREFIX = "yatramate_v2_imported_";
const IMPORTED_EXTRAS_MAP_PREFIX = "yatramate_v2_imported_extras_";
const STORAGE_EVENT = "yatramate-storage-change";

const DEFAULT_SAVED_PLACE_IDS = ["place-amber-fort", "place-lmb-johari"];
const DEFAULT_SAFETY_CHECKLIST_IDS = ["chk-id"];
const EMPTY_EXPENSES: CustomExpense[] = [];
const EMPTY_STRING_ARRAY: string[] = [];
const EMPTY_PERSONAL_CONTACTS: PersonalSafetyContact[] = [];
const EMPTY_BOOKING_RECORDS: UserBookingRecord[] = [];
const EMPTY_GUIDE_CONTACTS: UserGuideContact[] = [];

export const DEFAULT_LOCAL_TRAVEL_PREFERENCES: LocalTravelPreferences = {
  travelStyle: "Balanced",
  budgetPreference: "Mid-Range",
  interests: ["Heritage & Forts", "Local Food"],
  foodPreference: "No Preference",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

let cachedTripsRaw: string | null | undefined;
let cachedTripsValue: Trip[] = INITIAL_MOCK_TRIPS;

let cachedSavedRaw: string | null | undefined;
let cachedSavedValue: string[] = DEFAULT_SAVED_PLACE_IDS;

let cachedProfileRaw: string | null | undefined;
let cachedProfileValue: UserProfile = DEFAULT_USER_PROFILE;

let cachedExpensesRaw: string | null | undefined;
let cachedExpensesValue: CustomExpense[] = EMPTY_EXPENSES;

let cachedPrefsRaw: string | null | undefined;
let cachedPrefsValue: LocalTravelPreferences = DEFAULT_LOCAL_TRAVEL_PREFERENCES;

let cachedDismissedRaw: string | null | undefined;
let cachedDismissedValue: string[] = EMPTY_STRING_ARRAY;

let cachedChecklistRaw: string | null | undefined;
let cachedChecklistValue: string[] = DEFAULT_SAFETY_CHECKLIST_IDS;

let cachedPersonalContactsRaw: string | null | undefined;
let cachedPersonalContactsValue: PersonalSafetyContact[] = EMPTY_PERSONAL_CONTACTS;

let cachedBookingRecordsRaw: string | null | undefined;
let cachedBookingRecordsValue: UserBookingRecord[] = EMPTY_BOOKING_RECORDS;

let cachedGuideContactsRaw: string | null | undefined;
let cachedGuideContactsValue: UserGuideContact[] = EMPTY_GUIDE_CONTACTS;

function emitStorageChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(STORAGE_EVENT));
  }
}

export function subscribeToStorage(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const onChange = () => callback();
  window.addEventListener(STORAGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(STORAGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function getServerTripsSnapshot(): Trip[] {
  return INITIAL_MOCK_TRIPS;
}

export function getServerSavedPlaceIdsSnapshot(): string[] {
  return DEFAULT_SAVED_PLACE_IDS;
}

export function getServerProfileSnapshot(): UserProfile {
  return DEFAULT_USER_PROFILE;
}

export function getServerExpensesSnapshot(): CustomExpense[] {
  return EMPTY_EXPENSES;
}

export function getServerTravelPreferencesSnapshot(): LocalTravelPreferences {
  return DEFAULT_LOCAL_TRAVEL_PREFERENCES;
}

export function getServerDismissedNotificationsSnapshot(): string[] {
  return EMPTY_STRING_ARRAY;
}

export function getServerSafetyChecklistSnapshot(): string[] {
  return DEFAULT_SAFETY_CHECKLIST_IDS;
}

export function getServerPersonalSafetyContactsSnapshot(): PersonalSafetyContact[] {
  return EMPTY_PERSONAL_CONTACTS;
}

export function getServerUserBookingRecordsSnapshot(): UserBookingRecord[] {
  return EMPTY_BOOKING_RECORDS;
}

export function getServerUserGuideContactsSnapshot(): UserGuideContact[] {
  return EMPTY_GUIDE_CONTACTS;
}

export function loadTrips(): Trip[] {
  if (typeof window === "undefined") {
    return INITIAL_MOCK_TRIPS;
  }

  try {
    const raw = window.localStorage.getItem(TRIPS_STORAGE_KEY);
    if (raw === cachedTripsRaw) {
      return cachedTripsValue;
    }
    cachedTripsRaw = raw;

    if (!raw) {
      cachedTripsValue = INITIAL_MOCK_TRIPS;
      return cachedTripsValue;
    }
    const parsed = JSON.parse(raw) as Trip[];
    cachedTripsValue =
      Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_MOCK_TRIPS;
    return cachedTripsValue;
  } catch {
    return INITIAL_MOCK_TRIPS;
  }
}

export function persistTrips(trips: Trip[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const serialized = JSON.stringify(trips);
    cachedTripsRaw = serialized;
    cachedTripsValue = trips;
    window.localStorage.setItem(TRIPS_STORAGE_KEY, serialized);
    emitStorageChange();
  } catch {
    // Ignore storage quota errors in demo mode
  }
}

export function saveLocalTrip(
  existingTrips: Trip[],
  candidate: Trip
): { trips: Trip[]; savedTrip?: Trip; error?: string } {
  const previous = existingTrips.find((t) => t.id === candidate.id);
  const lockedDestination =
    previous && previous.isSaved
      ? previous.destination
      : candidate.destination.trim();

  const validation = validateAndNormalizeTrip({
    ...candidate,
    destination: lockedDestination,
  });

  if (!validation.valid || !validation.normalizedTrip) {
    return {
      trips: existingTrips,
      error: validation.errors[0] ?? "Invalid trip data.",
    };
  }

  const savedTrip: Trip = {
    ...validation.normalizedTrip,
    isSaved: true,
    version: previous ? (previous.version ?? 1) + 1 : 1,
    updatedAt: new Date().toISOString(),
  };

  const exists = existingTrips.some((t) => t.id === savedTrip.id);
  const next = exists
    ? existingTrips.map((t) => (t.id === savedTrip.id ? savedTrip : t))
    : [savedTrip, ...existingTrips];

  persistTrips(next);
  return { trips: next, savedTrip };
}

export function deleteLocalTrip(existingTrips: Trip[], tripId: string): Trip[] {
  const next = existingTrips.filter((t) => t.id !== tripId);
  persistTrips(next);
  return next;
}

export function loadSavedPlaceIds(): string[] {
  if (typeof window === "undefined") {
    return DEFAULT_SAVED_PLACE_IDS;
  }
  try {
    const raw = window.localStorage.getItem(SAVED_PLACES_STORAGE_KEY);
    if (raw === cachedSavedRaw) {
      return cachedSavedValue;
    }
    cachedSavedRaw = raw;

    if (!raw) {
      cachedSavedValue = DEFAULT_SAVED_PLACE_IDS;
      return cachedSavedValue;
    }
    const parsed = JSON.parse(raw) as string[];
    cachedSavedValue = Array.isArray(parsed) ? parsed : DEFAULT_SAVED_PLACE_IDS;
    return cachedSavedValue;
  } catch {
    return DEFAULT_SAVED_PLACE_IDS;
  }
}

export function persistSavedPlaceIds(ids: string[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const serialized = JSON.stringify(ids);
    cachedSavedRaw = serialized;
    cachedSavedValue = ids;
    window.localStorage.setItem(SAVED_PLACES_STORAGE_KEY, serialized);
    emitStorageChange();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadImportedLocalIds(userId: string): string[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(`${IMPORTED_MAP_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markLocalTripsImported(userId: string, importedIds: string[]): void {
  if (typeof window === "undefined" || importedIds.length === 0) {
    return;
  }
  try {
    const existing = new Set(loadImportedLocalIds(userId));
    for (const id of importedIds) {
      existing.add(id);
    }
    window.localStorage.setItem(
      `${IMPORTED_MAP_PREFIX}${userId}`,
      JSON.stringify(Array.from(existing))
    );
    emitStorageChange();
  } catch {
    // Ignore storage quota errors
  }
}

export type ExtraImportCategory =
  | "expenses"
  | "bookings"
  | "guides"
  | "safetyContacts";

export type ImportedExtrasMap = Record<ExtraImportCategory, string[]>;

const EMPTY_IMPORTED_EXTRAS_MAP: ImportedExtrasMap = {
  expenses: [],
  bookings: [],
  guides: [],
  safetyContacts: [],
};

export function loadImportedExtrasMap(userId: string): ImportedExtrasMap {
  if (typeof window === "undefined" || !userId) {
    return EMPTY_IMPORTED_EXTRAS_MAP;
  }
  try {
    const raw = window.localStorage.getItem(
      `${IMPORTED_EXTRAS_MAP_PREFIX}${userId}`
    );
    if (!raw) return EMPTY_IMPORTED_EXTRAS_MAP;
    const parsed = JSON.parse(raw) as Partial<ImportedExtrasMap>;
    return {
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      guides: Array.isArray(parsed.guides) ? parsed.guides : [],
      safetyContacts: Array.isArray(parsed.safetyContacts)
        ? parsed.safetyContacts
        : [],
    };
  } catch {
    return EMPTY_IMPORTED_EXTRAS_MAP;
  }
}

export function markExtraRecordsImported(
  userId: string,
  updates: Partial<Record<ExtraImportCategory, string[]>>
): ImportedExtrasMap {
  if (typeof window === "undefined" || !userId) {
    return EMPTY_IMPORTED_EXTRAS_MAP;
  }
  const current = loadImportedExtrasMap(userId);
  const next: ImportedExtrasMap = {
    expenses: Array.from(new Set([...current.expenses, ...(updates.expenses ?? [])])),
    bookings: Array.from(new Set([...current.bookings, ...(updates.bookings ?? [])])),
    guides: Array.from(new Set([...current.guides, ...(updates.guides ?? [])])),
    safetyContacts: Array.from(
      new Set([...current.safetyContacts, ...(updates.safetyContacts ?? [])])
    ),
  };
  try {
    window.localStorage.setItem(
      `${IMPORTED_EXTRAS_MAP_PREFIX}${userId}`,
      JSON.stringify(next)
    );
    emitStorageChange();
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function loadDemoProfile(): UserProfile {
  if (typeof window === "undefined") {
    return DEFAULT_USER_PROFILE;
  }
  try {
    const raw = window.localStorage.getItem(DEMO_PROFILE_STORAGE_KEY);
    if (raw === cachedProfileRaw) {
      return cachedProfileValue;
    }
    cachedProfileRaw = raw;

    if (!raw) {
      cachedProfileValue = DEFAULT_USER_PROFILE;
      return cachedProfileValue;
    }
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    const travelers = Math.floor(Number(parsed.defaultTravelers));
    cachedProfileValue = {
      displayName: typeof parsed.displayName === "string" ? parsed.displayName : "",
      defaultTravelers:
        Number.isFinite(travelers) && travelers >= 1 && travelers <= 20
          ? travelers
          : 2,
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : DEFAULT_USER_PROFILE.updatedAt,
    };
    return cachedProfileValue;
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

export function persistDemoProfile(input: {
  displayName: string;
  defaultTravelers: number;
}): { ok: boolean; profile?: UserProfile; message: string } {
  const travelers = Math.floor(Number(input.defaultTravelers));
  if (!Number.isFinite(travelers) || travelers < 1 || travelers > 20) {
    return {
      ok: false,
      message: "Default travelers must be between 1 and 20.",
    };
  }

  const nextProfile: UserProfile = {
    displayName: input.displayName.trim().slice(0, 80),
    defaultTravelers: travelers,
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(nextProfile);
      cachedProfileRaw = serialized;
      cachedProfileValue = nextProfile;
      window.localStorage.setItem(DEMO_PROFILE_STORAGE_KEY, serialized);
      emitStorageChange();
    } catch {
      // Ignore storage quota errors
    }
  }

  return {
    ok: true,
    profile: nextProfile,
    message: "Saved profile preferences in Local Demo Mode.",
  };
}

export function loadCustomExpenses(): CustomExpense[] {
  if (typeof window === "undefined") {
    return EMPTY_EXPENSES;
  }
  try {
    const raw = window.localStorage.getItem(CUSTOM_EXPENSES_STORAGE_KEY);
    if (raw === cachedExpensesRaw) {
      return cachedExpensesValue;
    }
    cachedExpensesRaw = raw;
    if (!raw) {
      cachedExpensesValue = EMPTY_EXPENSES;
      return cachedExpensesValue;
    }
    const parsed = JSON.parse(raw) as CustomExpense[];
    cachedExpensesValue = Array.isArray(parsed) ? parsed : EMPTY_EXPENSES;
    return cachedExpensesValue;
  } catch {
    return EMPTY_EXPENSES;
  }
}

export function persistCustomExpenses(expenses: CustomExpense[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const serialized = JSON.stringify(expenses);
    cachedExpensesRaw = serialized;
    cachedExpensesValue = expenses;
    window.localStorage.setItem(CUSTOM_EXPENSES_STORAGE_KEY, serialized);
    emitStorageChange();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalTravelPreferences(): LocalTravelPreferences {
  if (typeof window === "undefined") return DEFAULT_LOCAL_TRAVEL_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(TRAVEL_PREFS_STORAGE_KEY);
    if (raw === cachedPrefsRaw) return cachedPrefsValue;
    cachedPrefsRaw = raw;
    if (!raw) {
      cachedPrefsValue = DEFAULT_LOCAL_TRAVEL_PREFERENCES;
      return cachedPrefsValue;
    }
    const parsed = JSON.parse(raw) as Partial<LocalTravelPreferences>;
    cachedPrefsValue = {
      travelStyle: parsed.travelStyle ?? "Balanced",
      budgetPreference: parsed.budgetPreference ?? "Mid-Range",
      interests: Array.isArray(parsed.interests) ? parsed.interests : [],
      foodPreference: parsed.foodPreference ?? "No Preference",
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : DEFAULT_LOCAL_TRAVEL_PREFERENCES.updatedAt,
    };
    return cachedPrefsValue;
  } catch {
    return DEFAULT_LOCAL_TRAVEL_PREFERENCES;
  }
}

export function persistLocalTravelPreferences(
  input: Omit<LocalTravelPreferences, "updatedAt">
): LocalTravelPreferences {
  const next: LocalTravelPreferences = {
    ...input,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(next);
      cachedPrefsRaw = serialized;
      cachedPrefsValue = next;
      window.localStorage.setItem(TRAVEL_PREFS_STORAGE_KEY, serialized);
      emitStorageChange();
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function loadDismissedNotificationIds(): string[] {
  if (typeof window === "undefined") return EMPTY_STRING_ARRAY;
  try {
    const raw = window.localStorage.getItem(DISMISSED_NOTIF_STORAGE_KEY);
    if (raw === cachedDismissedRaw) return cachedDismissedValue;
    cachedDismissedRaw = raw;
    if (!raw) {
      cachedDismissedValue = EMPTY_STRING_ARRAY;
      return cachedDismissedValue;
    }
    const parsed = JSON.parse(raw) as string[];
    cachedDismissedValue = Array.isArray(parsed) ? parsed : EMPTY_STRING_ARRAY;
    return cachedDismissedValue;
  } catch {
    return EMPTY_STRING_ARRAY;
  }
}

export function persistDismissedNotificationIds(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(ids);
    cachedDismissedRaw = serialized;
    cachedDismissedValue = ids;
    window.localStorage.setItem(DISMISSED_NOTIF_STORAGE_KEY, serialized);
    emitStorageChange();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSafetyChecklistIds(): string[] {
  if (typeof window === "undefined") return DEFAULT_SAFETY_CHECKLIST_IDS;
  try {
    const raw = window.localStorage.getItem(SAFETY_CHECKLIST_STORAGE_KEY);
    if (raw === cachedChecklistRaw) return cachedChecklistValue;
    cachedChecklistRaw = raw;
    if (!raw) {
      cachedChecklistValue = DEFAULT_SAFETY_CHECKLIST_IDS;
      return cachedChecklistValue;
    }
    const parsed = JSON.parse(raw) as string[];
    cachedChecklistValue = Array.isArray(parsed)
      ? parsed
      : DEFAULT_SAFETY_CHECKLIST_IDS;
    return cachedChecklistValue;
  } catch {
    return DEFAULT_SAFETY_CHECKLIST_IDS;
  }
}

export function persistSafetyChecklistIds(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(ids);
    cachedChecklistRaw = serialized;
    cachedChecklistValue = ids;
    window.localStorage.setItem(SAFETY_CHECKLIST_STORAGE_KEY, serialized);
    emitStorageChange();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPersonalSafetyContacts(): PersonalSafetyContact[] {
  if (typeof window === "undefined") return EMPTY_PERSONAL_CONTACTS;
  try {
    const raw = window.localStorage.getItem(PERSONAL_SAFETY_CONTACTS_STORAGE_KEY);
    if (raw === cachedPersonalContactsRaw) return cachedPersonalContactsValue;
    cachedPersonalContactsRaw = raw;
    if (!raw) {
      cachedPersonalContactsValue = EMPTY_PERSONAL_CONTACTS;
      return cachedPersonalContactsValue;
    }
    const parsed = JSON.parse(raw) as PersonalSafetyContact[];
    cachedPersonalContactsValue = Array.isArray(parsed)
      ? parsed
      : EMPTY_PERSONAL_CONTACTS;
    return cachedPersonalContactsValue;
  } catch {
    return EMPTY_PERSONAL_CONTACTS;
  }
}

export function persistPersonalSafetyContacts(
  contacts: PersonalSafetyContact[]
): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(contacts);
    cachedPersonalContactsRaw = serialized;
    cachedPersonalContactsValue = contacts;
    window.localStorage.setItem(PERSONAL_SAFETY_CONTACTS_STORAGE_KEY, serialized);
    emitStorageChange();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUserBookingRecords(): UserBookingRecord[] {
  if (typeof window === "undefined") return EMPTY_BOOKING_RECORDS;
  try {
    const raw = window.localStorage.getItem(USER_BOOKING_RECORDS_STORAGE_KEY);
    if (raw === cachedBookingRecordsRaw) return cachedBookingRecordsValue;
    cachedBookingRecordsRaw = raw;
    if (!raw) {
      cachedBookingRecordsValue = EMPTY_BOOKING_RECORDS;
      return cachedBookingRecordsValue;
    }
    const parsed = JSON.parse(raw) as UserBookingRecord[];
    cachedBookingRecordsValue = Array.isArray(parsed)
      ? parsed
      : EMPTY_BOOKING_RECORDS;
    return cachedBookingRecordsValue;
  } catch {
    return EMPTY_BOOKING_RECORDS;
  }
}

export function persistUserBookingRecords(records: UserBookingRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(records);
    cachedBookingRecordsRaw = serialized;
    cachedBookingRecordsValue = records;
    window.localStorage.setItem(USER_BOOKING_RECORDS_STORAGE_KEY, serialized);
    emitStorageChange();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUserGuideContacts(): UserGuideContact[] {
  if (typeof window === "undefined") return EMPTY_GUIDE_CONTACTS;
  try {
    const raw = window.localStorage.getItem(USER_GUIDE_CONTACTS_STORAGE_KEY);
    if (raw === cachedGuideContactsRaw) return cachedGuideContactsValue;
    cachedGuideContactsRaw = raw;
    if (!raw) {
      cachedGuideContactsValue = EMPTY_GUIDE_CONTACTS;
      return cachedGuideContactsValue;
    }
    const parsed = JSON.parse(raw) as UserGuideContact[];
    cachedGuideContactsValue = Array.isArray(parsed)
      ? parsed
      : EMPTY_GUIDE_CONTACTS;
    return cachedGuideContactsValue;
  } catch {
    return EMPTY_GUIDE_CONTACTS;
  }
}

export function persistUserGuideContacts(contacts: UserGuideContact[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(contacts);
    cachedGuideContactsRaw = serialized;
    cachedGuideContactsValue = contacts;
    window.localStorage.setItem(USER_GUIDE_CONTACTS_STORAGE_KEY, serialized);
    emitStorageChange();
  } catch {
    // Ignore storage quota errors
  }
}

export function resetDemoData(): { trips: Trip[]; savedPlaceIds: string[] } {
  if (typeof window !== "undefined") {
    try {
      cachedTripsRaw = null;
      cachedTripsValue = INITIAL_MOCK_TRIPS;
      cachedSavedRaw = null;
      cachedSavedValue = DEFAULT_SAVED_PLACE_IDS;
      cachedProfileRaw = null;
      cachedProfileValue = DEFAULT_USER_PROFILE;
      window.localStorage.removeItem(TRIPS_STORAGE_KEY);
      window.localStorage.removeItem(SAVED_PLACES_STORAGE_KEY);
      window.localStorage.removeItem(DEMO_PROFILE_STORAGE_KEY);
      emitStorageChange();
    } catch {
      // Ignore storage errors
    }
  }
  return {
    trips: INITIAL_MOCK_TRIPS,
    savedPlaceIds: DEFAULT_SAVED_PLACE_IDS,
  };
}
