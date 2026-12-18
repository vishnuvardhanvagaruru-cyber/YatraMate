"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { User } from "@supabase/supabase-js";
import {
  deleteCloudBookingRecord,
  deleteCloudExpense,
  deleteCloudGuideContact,
  deleteCloudPersonalSafetyContact,
  fetchAllCloudExtras,
  importLocalExtrasToCloud,
  saveCloudSafetyChecklist,
  saveCloudTravelPreferences,
  upsertCloudBookingRecord,
  upsertCloudExpense,
  upsertCloudGuideContact,
  upsertCloudPersonalSafetyContact,
  type ImportExtrasResult,
  type OptimisticSaveResult,
} from "@/lib/cloudExtras";
import {
  DEFAULT_USER_PROFILE,
  fetchCloudProfile,
  saveCloudProfile,
} from "@/lib/cloudProfile";
import {
  deleteCloudTrip,
  fetchCloudSavedPlaceIds,
  fetchCloudTrips,
  importLocalTripsToCloud,
  insertCloudTrip,
  setCloudPlaceSaved,
  updateCloudTrip,
  type ImportLocalTripsResult,
  type SaveCloudTripResult,
} from "@/lib/cloudTrips";
import {
  DEFAULT_LOCAL_TRAVEL_PREFERENCES,
  deleteLocalTrip,
  getServerExpensesSnapshot,
  getServerPersonalSafetyContactsSnapshot,
  getServerProfileSnapshot,
  getServerSafetyChecklistSnapshot,
  getServerSavedPlaceIdsSnapshot,
  getServerTravelPreferencesSnapshot,
  getServerTripsSnapshot,
  getServerUserBookingRecordsSnapshot,
  getServerUserGuideContactsSnapshot,
  loadCustomExpenses,
  loadDemoProfile,
  loadImportedExtrasMap,
  loadImportedLocalIds,
  loadLocalTravelPreferences,
  loadPersonalSafetyContacts,
  loadSafetyChecklistIds,
  loadSavedPlaceIds,
  loadTrips,
  loadUserBookingRecords,
  loadUserGuideContacts,
  markExtraRecordsImported,
  markLocalTripsImported,
  persistCustomExpenses,
  persistDemoProfile,
  persistLocalTravelPreferences,
  persistPersonalSafetyContacts,
  persistSafetyChecklistIds,
  persistSavedPlaceIds,
  persistUserBookingRecords,
  persistUserGuideContacts,
  resetDemoData,
  saveLocalTrip,
  subscribeToStorage,
  type ImportedExtrasMap,
} from "@/lib/storage";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/config";
import type {
  CustomExpense,
  LocalTravelPreferences,
  PersonalSafetyContact,
  PlaceCategory,
  Trip,
  UserBookingRecord,
  UserGuideContact,
  UserProfile,
} from "@/types/travel";

const EMPTY_IMPORTED_EXTRAS: ImportedExtrasMap = {
  expenses: [],
  bookings: [],
  guides: [],
  safetyContacts: [],
};

export interface TravelPreferencesConflict {
  latestValue: LocalTravelPreferences;
  latestUpdatedAt: string | null;
  pendingLocalDraft: Omit<LocalTravelPreferences, "updatedAt">;
  message: string;
}

export interface SafetyChecklistConflict {
  latestChecklistIds: string[];
  latestUpdatedAt: string | null;
  pendingLocalChecklistIds: string[];
  message: string;
}

export type ExtraStorageScope =
  | "cloud"
  | "browser"
  | "browser-pending-migration";

interface YatraMateContextValue {
  supabaseConfigured: boolean;
  user: User | null;
  authLoading: boolean;
  syncMode: "cloud" | "demo";
  cloudLoading: boolean;
  cloudError: string | null;
  extraCloudTablesReady: boolean;
  extraCloudTablesNotice: string | null;
  extraStorageScope: ExtraStorageScope;
  trips: Trip[];
  savedPlaceIds: string[];
  profile: UserProfile;
  pendingLocalTrips: Trip[];
  travelPreferences: LocalTravelPreferences;
  travelPreferencesUpdatedAt: string | null;
  travelPreferencesExistsInCloud: boolean;
  travelPreferencesConflict: TravelPreferencesConflict | null;
  customExpenses: CustomExpense[];
  bookingRecords: UserBookingRecord[];
  guideContacts: UserGuideContact[];
  safetyChecklistIds: string[];
  safetyChecklistUpdatedAt: string | null;
  safetyChecklistExistsInCloud: boolean;
  safetyChecklistConflict: SafetyChecklistConflict | null;
  personalSafetyContacts: PersonalSafetyContact[];
  pendingExtraImports: {
    expenses: CustomExpense[];
    bookings: UserBookingRecord[];
    guides: UserGuideContact[];
    safetyContacts: PersonalSafetyContact[];
    totalSensitiveCount: number;
  };
  saveTrip: (trip: Trip) => Promise<SaveCloudTripResult>;
  removeTrip: (tripId: string) => Promise<{ ok: boolean; message: string }>;
  toggleSavePlace: (placeId: string) => Promise<{ ok: boolean; message?: string }>;
  saveProfile: (input: {
    displayName: string;
    defaultTravelers: number;
  }) => Promise<{ ok: boolean; message: string }>;
  saveTravelPreferences: (
    input: Omit<LocalTravelPreferences, "updatedAt">,
    options?: { forceOverwrite?: boolean }
  ) => Promise<OptimisticSaveResult<LocalTravelPreferences>>;
  resolveTravelPreferencesConflict: (
    choice: "use_cloud" | "overwrite_cloud"
  ) => Promise<OptimisticSaveResult<LocalTravelPreferences>>;
  saveExpense: (input: {
    id?: string;
    tripId: string;
    title: string;
    category: PlaceCategory;
    amountInr: number;
    note: string;
  }) => Promise<{ ok: boolean; message: string }>;
  removeExpense: (expenseId: string) => Promise<{ ok: boolean; message: string }>;
  saveBookingRecord: (
    input: Omit<UserBookingRecord, "id" | "createdAt" | "updatedAt"> & {
      id?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
  removeBookingRecord: (
    recordId: string
  ) => Promise<{ ok: boolean; message: string }>;
  saveGuideContact: (
    input: Omit<UserGuideContact, "id" | "createdAt" | "updatedAt"> & {
      id?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
  removeGuideContact: (
    contactId: string
  ) => Promise<{ ok: boolean; message: string }>;
  toggleSafetyChecklistItem: (
    itemId: string
  ) => Promise<OptimisticSaveResult<string[]>>;
  resolveSafetyChecklistConflict: (
    choice: "use_cloud" | "overwrite_cloud"
  ) => Promise<OptimisticSaveResult<string[]>>;
  savePersonalSafetyContact: (
    input: Omit<PersonalSafetyContact, "id" | "createdAt" | "updatedAt"> & {
      id?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
  removePersonalSafetyContact: (
    contactId: string
  ) => Promise<{ ok: boolean; message: string }>;
  importPendingLocalTrips: () => Promise<ImportLocalTripsResult>;
  importLocalExtras: (options: {
    importTrips: boolean;
    importExpenses: boolean;
    importBookings: boolean;
    importGuides: boolean;
    importSafetyContacts: boolean;
    importPreferences: boolean;
    importChecklist: boolean;
    overwritePreferencesConflict?: boolean;
    overwriteChecklistConflict?: boolean;
  }) => Promise<ImportExtrasResult>;
  refreshCloudData: () => Promise<void>;
  resetLocalDemo: () => void;
  signOut: () => Promise<void>;
}

const YatraMateContext = createContext<YatraMateContextValue | null>(null);

export function YatraMateProvider({ children }: { children: React.ReactNode }) {
  const supabaseConfigured = useMemo(() => getSupabaseEnv().isConfigured, []);
  const supabase = useMemo(() => getBrowserSupabaseClient(), []);

  const localTrips = useSyncExternalStore(
    subscribeToStorage,
    loadTrips,
    getServerTripsSnapshot
  );
  const localSavedPlaceIds = useSyncExternalStore(
    subscribeToStorage,
    loadSavedPlaceIds,
    getServerSavedPlaceIdsSnapshot
  );
  const localProfile = useSyncExternalStore(
    subscribeToStorage,
    loadDemoProfile,
    getServerProfileSnapshot
  );
  const localTravelPrefs = useSyncExternalStore(
    subscribeToStorage,
    loadLocalTravelPreferences,
    getServerTravelPreferencesSnapshot
  );
  const localExpenses = useSyncExternalStore(
    subscribeToStorage,
    loadCustomExpenses,
    getServerExpensesSnapshot
  );
  const localBookings = useSyncExternalStore(
    subscribeToStorage,
    loadUserBookingRecords,
    getServerUserBookingRecordsSnapshot
  );
  const localGuides = useSyncExternalStore(
    subscribeToStorage,
    loadUserGuideContacts,
    getServerUserGuideContactsSnapshot
  );
  const localChecklistIds = useSyncExternalStore(
    subscribeToStorage,
    loadSafetyChecklistIds,
    getServerSafetyChecklistSnapshot
  );
  const localSafetyContacts = useSyncExternalStore(
    subscribeToStorage,
    loadPersonalSafetyContacts,
    getServerPersonalSafetyContactsSnapshot
  );

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(supabaseConfigured);
  const [cloudLoading, setCloudLoading] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudTrips, setCloudTrips] = useState<Trip[]>([]);
  const [cloudSavedPlaceIds, setCloudSavedPlaceIds] = useState<string[]>([]);
  const [cloudProfile, setCloudProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [importedLocalIds, setImportedLocalIds] = useState<string[]>([]);
  const [importedExtrasMap, setImportedExtrasMap] =
    useState<ImportedExtrasMap>(EMPTY_IMPORTED_EXTRAS);

  const [extraCloudTablesReady, setExtraCloudTablesReady] = useState<boolean>(false);
  const [extraCloudTablesNotice, setExtraCloudTablesNotice] = useState<string | null>(null);
  const [cloudTravelPrefs, setCloudTravelPrefs] = useState<LocalTravelPreferences>(
    DEFAULT_LOCAL_TRAVEL_PREFERENCES
  );
  const [cloudTravelPrefsUpdatedAt, setCloudTravelPrefsUpdatedAt] =
    useState<string | null>(null);
  const [cloudTravelPrefsExists, setCloudTravelPrefsExists] =
    useState<boolean>(false);
  const [travelPreferencesConflict, setTravelPreferencesConflict] =
    useState<TravelPreferencesConflict | null>(null);

  const [cloudExpenses, setCloudExpenses] = useState<CustomExpense[]>([]);
  const [cloudBookings, setCloudBookings] = useState<UserBookingRecord[]>([]);
  const [cloudGuides, setCloudGuides] = useState<UserGuideContact[]>([]);
  const [cloudChecklistIds, setCloudChecklistIds] = useState<string[]>([]);
  const [cloudChecklistUpdatedAt, setCloudChecklistUpdatedAt] =
    useState<string | null>(null);
  const [cloudChecklistExists, setCloudChecklistExists] = useState<boolean>(false);
  const [safetyChecklistConflict, setSafetyChecklistConflict] =
    useState<SafetyChecklistConflict | null>(null);
  const [cloudSafetyContacts, setCloudSafetyContacts] = useState<
    PersonalSafetyContact[]
  >([]);

  const resetCloudExtraState = useCallback(() => {
    setExtraCloudTablesReady(false);
    setExtraCloudTablesNotice(null);
    setCloudTravelPrefs(DEFAULT_LOCAL_TRAVEL_PREFERENCES);
    setCloudTravelPrefsUpdatedAt(null);
    setCloudTravelPrefsExists(false);
    setTravelPreferencesConflict(null);
    setCloudExpenses([]);
    setCloudBookings([]);
    setCloudGuides([]);
    setCloudChecklistIds([]);
    setCloudChecklistUpdatedAt(null);
    setCloudChecklistExists(false);
    setSafetyChecklistConflict(null);
    setCloudSafetyContacts([]);
    setImportedExtrasMap(EMPTY_IMPORTED_EXTRAS);
  }, []);

  const loadCloudDataForUser = useCallback(
    async (activeUser: User) => {
      if (!supabase) return;
      setCloudLoading(true);
      setCloudError(null);

      try {
        const [tripsRes, savedRes, profileRes, extrasRes] = await Promise.all([
          fetchCloudTrips(supabase, activeUser.id),
          fetchCloudSavedPlaceIds(supabase, activeUser.id),
          fetchCloudProfile(supabase, activeUser.id),
          fetchAllCloudExtras(supabase, activeUser.id),
        ]);

        if (tripsRes.error) {
          setCloudError(tripsRes.error);
        } else {
          setCloudTrips(tripsRes.trips);
        }

        if (savedRes.error) {
          setCloudError((prev) => prev ?? savedRes.error ?? null);
        } else {
          setCloudSavedPlaceIds(savedRes.placeIds);
        }

        if (profileRes.error) {
          setCloudError((prev) => prev ?? profileRes.error ?? null);
        } else {
          setCloudProfile(profileRes.profile);
        }

        setExtraCloudTablesReady(extrasRes.tablesReady);
        setExtraCloudTablesNotice(extrasRes.notice ?? null);
        if (extrasRes.error) {
          setCloudError((prev) => prev ?? extrasRes.error ?? null);
        }
        if (extrasRes.tablesReady) {
          setCloudTravelPrefs(extrasRes.preferences.value);
          setCloudTravelPrefsUpdatedAt(extrasRes.preferences.updatedAt);
          setCloudTravelPrefsExists(extrasRes.preferences.existsInCloud);
          setCloudExpenses(extrasRes.expenses);
          setCloudBookings(extrasRes.bookings);
          setCloudGuides(extrasRes.guides);
          setCloudChecklistIds(extrasRes.safetyChecklist.checklistIds);
          setCloudChecklistUpdatedAt(extrasRes.safetyChecklist.updatedAt);
          setCloudChecklistExists(extrasRes.safetyChecklist.existsInCloud);
          setCloudSafetyContacts(extrasRes.personalSafetyContacts);
          setTravelPreferencesConflict(null);
          setSafetyChecklistConflict(null);
        }

        setImportedLocalIds(loadImportedLocalIds(activeUser.id));
        setImportedExtrasMap(loadImportedExtrasMap(activeUser.id));
      } catch (err) {
        setCloudError(
          err instanceof Error ? err.message : "Failed to load cloud data."
        );
      } finally {
        setCloudLoading(false);
      }
    },
    [supabase]
  );

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let cancelled = false;

    const initAuth = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (cancelled) return;
        const activeUser = data.user ?? null;
        setUser(activeUser);
        setAuthLoading(false);
        if (activeUser) {
          await loadCloudDataForUser(activeUser);
        }
      } catch {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    };

    void initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setAuthLoading(false);
      if (nextUser) {
        void loadCloudDataForUser(nextUser);
      } else {
        setCloudTrips([]);
        setCloudSavedPlaceIds([]);
        setCloudProfile(DEFAULT_USER_PROFILE);
        setImportedLocalIds([]);
        setCloudError(null);
        resetCloudExtraState();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [loadCloudDataForUser, resetCloudExtraState, supabase]);

  const syncMode: "cloud" | "demo" =
    supabaseConfigured && user ? "cloud" : "demo";

  const usingCloudExtras = syncMode === "cloud" && extraCloudTablesReady;
  const extraStorageScope: ExtraStorageScope =
    syncMode === "demo"
      ? "browser"
      : extraCloudTablesReady
      ? "cloud"
      : "browser-pending-migration";

  const trips = syncMode === "cloud" ? cloudTrips : localTrips;
  const savedPlaceIds =
    syncMode === "cloud" ? cloudSavedPlaceIds : localSavedPlaceIds;
  const profile = syncMode === "cloud" ? cloudProfile : localProfile;

  const travelPreferences = usingCloudExtras
    ? cloudTravelPrefs
    : localTravelPrefs;
  const customExpenses = usingCloudExtras ? cloudExpenses : localExpenses;
  const bookingRecords = usingCloudExtras ? cloudBookings : localBookings;
  const guideContacts = usingCloudExtras ? cloudGuides : localGuides;
  const safetyChecklistIds = usingCloudExtras
    ? cloudChecklistIds
    : localChecklistIds;
  const personalSafetyContacts = usingCloudExtras
    ? cloudSafetyContacts
    : localSafetyContacts;

  const pendingLocalTrips = useMemo(() => {
    if (syncMode !== "cloud") return [];
    const importedSet = new Set(importedLocalIds);
    return localTrips.filter((t) => !importedSet.has(t.id));
  }, [importedLocalIds, localTrips, syncMode]);

  const pendingExtraImports = useMemo(() => {
    if (syncMode !== "cloud" || !extraCloudTablesReady) {
      return {
        expenses: [],
        bookings: [],
        guides: [],
        safetyContacts: [],
        totalSensitiveCount: 0,
      };
    }

    const expSet = new Set(importedExtrasMap.expenses);
    const bookSet = new Set(importedExtrasMap.bookings);
    const guideSet = new Set(importedExtrasMap.guides);
    const contactSet = new Set(importedExtrasMap.safetyContacts);

    const expenses = localExpenses.filter((e) => !expSet.has(e.id));
    const bookings = localBookings.filter((b) => !bookSet.has(b.id));
    const guides = localGuides.filter((g) => !guideSet.has(g.id));
    const safetyContacts = localSafetyContacts.filter((c) => !contactSet.has(c.id));

    return {
      expenses,
      bookings,
      guides,
      safetyContacts,
      totalSensitiveCount:
        expenses.length + bookings.length + guides.length + safetyContacts.length,
    };
  }, [
    extraCloudTablesReady,
    importedExtrasMap,
    localBookings,
    localExpenses,
    localGuides,
    localSafetyContacts,
    syncMode,
  ]);

  const cloudTripIdSet = useMemo(
    () => new Set(cloudTrips.map((t) => t.id)),
    [cloudTrips]
  );

  const refreshCloudData = useCallback(async () => {
    if (user) {
      await loadCloudDataForUser(user);
    }
  }, [loadCloudDataForUser, user]);

  const saveTrip = useCallback(
    async (trip: Trip): Promise<SaveCloudTripResult> => {
      if (syncMode === "demo" || !supabase || !user) {
        const res = saveLocalTrip(localTrips, trip);
        if (res.error || !res.savedTrip) {
          return {
            ok: false,
            message: res.error ?? "Could not save trip locally.",
          };
        }
        return {
          ok: true,
          trip: res.savedTrip,
          message: `Saved "${res.savedTrip.destination}" in Local Demo Mode. Destination is now locked.`,
        };
      }

      if (!trip.isSaved) {
        const result = await insertCloudTrip(supabase, user.id, trip);
        if (result.ok && result.trip) {
          setCloudTrips((prev) => [result.trip!, ...prev]);
        }
        return result;
      }

      const result = await updateCloudTrip(supabase, user.id, trip);
      if (result.ok && result.trip) {
        setCloudTrips((prev) =>
          prev.map((item) => (item.id === result.trip!.id ? result.trip! : item))
        );
      } else if (result.conflict && result.latestTrip) {
        setCloudTrips((prev) =>
          prev.map((item) =>
            item.id === result.latestTrip!.id ? result.latestTrip! : item
          )
        );
      }
      return result;
    },
    [localTrips, supabase, syncMode, user]
  );

  const removeTrip = useCallback(
    async (tripId: string): Promise<{ ok: boolean; message: string }> => {
      if (syncMode === "demo" || !supabase || !user) {
        deleteLocalTrip(localTrips, tripId);
        return { ok: true, message: "Removed trip from Local Demo Mode." };
      }

      const res = await deleteCloudTrip(supabase, user.id, tripId);
      if (res.ok) {
        setCloudTrips((prev) => prev.filter((t) => t.id !== tripId));
        if (extraCloudTablesReady) {
          setCloudExpenses((prev) => prev.filter((e) => e.tripId !== tripId));
          setCloudBookings((prev) =>
            prev.map((b) => (b.tripId === tripId ? { ...b, tripId: undefined } : b))
          );
          setCloudGuides((prev) =>
            prev.map((g) => (g.tripId === tripId ? { ...g, tripId: undefined } : g))
          );
        }
      }
      return res;
    },
    [extraCloudTablesReady, localTrips, supabase, syncMode, user]
  );

  const toggleSavePlace = useCallback(
    async (placeId: string): Promise<{ ok: boolean; message?: string }> => {
      if (syncMode === "demo" || !supabase || !user) {
        const next = localSavedPlaceIds.includes(placeId)
          ? localSavedPlaceIds.filter((id) => id !== placeId)
          : [...localSavedPlaceIds, placeId];
        persistSavedPlaceIds(next);
        return { ok: true };
      }

      const currentlySaved = cloudSavedPlaceIds.includes(placeId);
      const shouldSave = !currentlySaved;
      const res = await setCloudPlaceSaved(supabase, user.id, placeId, shouldSave);
      if (res.ok) {
        setCloudSavedPlaceIds((prev) =>
          shouldSave
            ? prev.includes(placeId)
              ? prev
              : [...prev, placeId]
            : prev.filter((id) => id !== placeId)
        );
      }
      return res;
    },
    [cloudSavedPlaceIds, localSavedPlaceIds, supabase, syncMode, user]
  );

  const saveProfile = useCallback(
    async (input: {
      displayName: string;
      defaultTravelers: number;
    }): Promise<{ ok: boolean; message: string }> => {
      if (syncMode === "demo" || !supabase || !user) {
        const res = persistDemoProfile(input);
        return { ok: res.ok, message: res.message };
      }

      const res = await saveCloudProfile(supabase, user.id, input);
      if (res.ok && res.profile) {
        setCloudProfile(res.profile);
      }
      return { ok: res.ok, message: res.message };
    },
    [supabase, syncMode, user]
  );

  const saveTravelPreferences = useCallback(
    async (
      input: Omit<LocalTravelPreferences, "updatedAt">,
      options?: { forceOverwrite?: boolean }
    ): Promise<OptimisticSaveResult<LocalTravelPreferences>> => {
      if (!usingCloudExtras || !supabase || !user) {
        const saved = persistLocalTravelPreferences(input);
        return {
          ok: true,
          value: saved,
          updatedAt: saved.updatedAt,
          message:
            syncMode === "cloud" && !extraCloudTablesReady
              ? "Saved travel preferences in this browser (cloud sync tables pending migration)."
              : "Saved travel preferences in this browser.",
        };
      }

      const res = await saveCloudTravelPreferences(
        supabase,
        user.id,
        input,
        cloudTravelPrefsUpdatedAt,
        Boolean(options?.forceOverwrite)
      );

      if (res.ok && res.value) {
        setCloudTravelPrefs(res.value);
        setCloudTravelPrefsUpdatedAt(res.updatedAt ?? res.value.updatedAt);
        setCloudTravelPrefsExists(true);
        setTravelPreferencesConflict(null);
      } else if (res.conflict && res.latestValue) {
        setTravelPreferencesConflict({
          latestValue: res.latestValue,
          latestUpdatedAt: res.latestUpdatedAt ?? null,
          pendingLocalDraft: input,
          message: res.message,
        });
      }

      return res;
    },
    [
      cloudTravelPrefsUpdatedAt,
      extraCloudTablesReady,
      supabase,
      syncMode,
      user,
      usingCloudExtras,
    ]
  );

  const resolveTravelPreferencesConflict = useCallback(
    async (
      choice: "use_cloud" | "overwrite_cloud"
    ): Promise<OptimisticSaveResult<LocalTravelPreferences>> => {
      if (!travelPreferencesConflict) {
        return { ok: true, value: cloudTravelPrefs, message: "No conflict to resolve." };
      }

      if (choice === "use_cloud") {
        setCloudTravelPrefs(travelPreferencesConflict.latestValue);
        setCloudTravelPrefsUpdatedAt(travelPreferencesConflict.latestUpdatedAt);
        setCloudTravelPrefsExists(travelPreferencesConflict.latestUpdatedAt !== null);
        setTravelPreferencesConflict(null);
        return {
          ok: true,
          value: travelPreferencesConflict.latestValue,
          updatedAt: travelPreferencesConflict.latestUpdatedAt,
          message: "Loaded the latest travel preferences from your cloud account.",
        };
      }

      if (!supabase || !user) {
        return { ok: false, message: "Sign in to update cloud preferences." };
      }

      const res = await saveCloudTravelPreferences(
        supabase,
        user.id,
        travelPreferencesConflict.pendingLocalDraft,
        travelPreferencesConflict.latestUpdatedAt,
        true
      );
      if (res.ok && res.value) {
        setCloudTravelPrefs(res.value);
        setCloudTravelPrefsUpdatedAt(res.updatedAt ?? res.value.updatedAt);
        setCloudTravelPrefsExists(true);
        setTravelPreferencesConflict(null);
      }
      return res;
    },
    [cloudTravelPrefs, supabase, travelPreferencesConflict, user]
  );

  const saveExpense = useCallback(
    async (input: {
      id?: string;
      tripId: string;
      title: string;
      category: PlaceCategory;
      amountInr: number;
      note: string;
    }): Promise<{ ok: boolean; message: string }> => {
      const cleanTitle = input.title.trim();
      if (!cleanTitle) {
        return { ok: false, message: "Enter an expense title before saving." };
      }
      if (!Number.isFinite(input.amountInr) || input.amountInr <= 0) {
        return { ok: false, message: "Enter an expense amount greater than 0." };
      }

      if (!usingCloudExtras || !supabase || !user) {
        const nowIso = new Date().toISOString();
        if (input.id) {
          const next = localExpenses.map((e) =>
            e.id === input.id
              ? {
                  ...e,
                  tripId: input.tripId,
                  title: cleanTitle,
                  category: input.category,
                  amountInr: Math.round(input.amountInr),
                  note: input.note.trim(),
                  updatedAt: nowIso,
                }
              : e
          );
          persistCustomExpenses(next);
          return { ok: true, message: `Updated "${cleanTitle}" in this browser.` };
        }

        const created: CustomExpense = {
          id: `exp-${Date.now()}`,
          tripId: input.tripId,
          title: cleanTitle,
          category: input.category,
          amountInr: Math.round(input.amountInr),
          note: input.note.trim(),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        persistCustomExpenses([created, ...localExpenses]);
        return { ok: true, message: `Added "${cleanTitle}" in this browser.` };
      }

      const res = await upsertCloudExpense(supabase, user.id, cloudTripIdSet, input);
      if (res.ok && res.expense) {
        setCloudExpenses((prev) =>
          input.id
            ? prev.map((e) => (e.id === res.expense!.id ? res.expense! : e))
            : [res.expense!, ...prev]
        );
      }
      return { ok: res.ok, message: res.message };
    },
    [cloudTripIdSet, localExpenses, supabase, user, usingCloudExtras]
  );

  const removeExpense = useCallback(
    async (expenseId: string): Promise<{ ok: boolean; message: string }> => {
      if (!usingCloudExtras || !supabase || !user) {
        persistCustomExpenses(localExpenses.filter((e) => e.id !== expenseId));
        return { ok: true, message: "Removed expense from this browser." };
      }

      const res = await deleteCloudExpense(supabase, user.id, expenseId);
      if (res.ok) {
        setCloudExpenses((prev) => prev.filter((e) => e.id !== expenseId));
      }
      return res;
    },
    [localExpenses, supabase, user, usingCloudExtras]
  );

  const saveBookingRecord = useCallback(
    async (
      input: Omit<UserBookingRecord, "id" | "createdAt" | "updatedAt"> & {
        id?: string;
      }
    ): Promise<{ ok: boolean; message: string }> => {
      const cleanTitle = input.title.trim();
      if (!cleanTitle) {
        return {
          ok: false,
          message:
            "Enter a booking title or route name (for example, Shatabdi Express or Hotel Check-in).",
        };
      }

      if (!usingCloudExtras || !supabase || !user) {
        const nowIso = new Date().toISOString();
        if (input.id) {
          const next = localBookings.map((r) =>
            r.id === input.id
              ? {
                  ...r,
                  ...input,
                  title: cleanTitle,
                  providerName: input.providerName.trim(),
                  referenceCode: input.referenceCode.trim(),
                  fromCity: input.fromCity.trim(),
                  toCity: input.toCity.trim(),
                  notes: input.notes.trim(),
                  updatedAt: nowIso,
                }
              : r
          );
          persistUserBookingRecords(next);
          return {
            ok: true,
            message: `Updated "${cleanTitle}" locally in this browser. YatraMate does not purchase tickets or verify PNR status.`,
          };
        }

        const created: UserBookingRecord = {
          id: `booking-${Date.now()}`,
          recordType: input.recordType,
          title: cleanTitle,
          providerName: input.providerName.trim(),
          referenceCode: input.referenceCode.trim(),
          fromCity: input.fromCity.trim(),
          toCity: input.toCity.trim(),
          eventDate: input.eventDate,
          travelers: Math.max(1, input.travelers),
          amountInr: Math.max(0, input.amountInr),
          tripId: input.tripId || undefined,
          notes: input.notes.trim(),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        persistUserBookingRecords([created, ...localBookings]);
        return {
          ok: true,
          message:
            "Saved your booking/transit note locally in this browser. YatraMate does not purchase tickets or verify PNR status.",
        };
      }

      const res = await upsertCloudBookingRecord(
        supabase,
        user.id,
        cloudTripIdSet,
        input
      );
      if (res.ok && res.record) {
        setCloudBookings((prev) =>
          input.id
            ? prev.map((r) => (r.id === res.record!.id ? res.record! : r))
            : [res.record!, ...prev]
        );
      }
      return { ok: res.ok, message: res.message };
    },
    [cloudTripIdSet, localBookings, supabase, user, usingCloudExtras]
  );

  const removeBookingRecord = useCallback(
    async (recordId: string): Promise<{ ok: boolean; message: string }> => {
      if (!usingCloudExtras || !supabase || !user) {
        persistUserBookingRecords(localBookings.filter((r) => r.id !== recordId));
        return { ok: true, message: "Removed booking note from this browser." };
      }

      const res = await deleteCloudBookingRecord(supabase, user.id, recordId);
      if (res.ok) {
        setCloudBookings((prev) => prev.filter((r) => r.id !== recordId));
      }
      return res;
    },
    [localBookings, supabase, user, usingCloudExtras]
  );

  const saveGuideContact = useCallback(
    async (
      input: Omit<UserGuideContact, "id" | "createdAt" | "updatedAt"> & {
        id?: string;
      }
    ): Promise<{ ok: boolean; message: string }> => {
      const cleanName = input.name.trim();
      const cleanDest = input.destination.trim();
      if (!cleanName || !cleanDest) {
        return {
          ok: false,
          message: "Enter both a guide/host name and a destination before saving.",
        };
      }

      if (!usingCloudExtras || !supabase || !user) {
        const nowIso = new Date().toISOString();
        if (input.id) {
          const next = localGuides.map((g) =>
            g.id === input.id
              ? {
                  ...g,
                  ...input,
                  name: cleanName,
                  destination: cleanDest,
                  contactInfo: input.contactInfo.trim(),
                  languages: input.languages.trim(),
                  notes: input.notes.trim(),
                  updatedAt: nowIso,
                }
              : g
          );
          persistUserGuideContacts(next);
          return {
            ok: true,
            message: `Updated "${cleanName}" locally in this browser. YatraMate does not verify guides.`,
          };
        }

        const created: UserGuideContact = {
          id: `guide-contact-${Date.now()}`,
          name: cleanName,
          destination: cleanDest,
          contactInfo: input.contactInfo.trim(),
          languages: input.languages.trim(),
          tripId: input.tripId || undefined,
          notes: input.notes.trim(),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        persistUserGuideContacts([created, ...localGuides]);
        return {
          ok: true,
          message:
            "Saved contact note locally in this browser. YatraMate does not verify guides or contact them on your behalf.",
        };
      }

      const res = await upsertCloudGuideContact(
        supabase,
        user.id,
        cloudTripIdSet,
        input
      );
      if (res.ok && res.contact) {
        setCloudGuides((prev) =>
          input.id
            ? prev.map((g) => (g.id === res.contact!.id ? res.contact! : g))
            : [res.contact!, ...prev]
        );
      }
      return { ok: res.ok, message: res.message };
    },
    [cloudTripIdSet, localGuides, supabase, user, usingCloudExtras]
  );

  const removeGuideContact = useCallback(
    async (contactId: string): Promise<{ ok: boolean; message: string }> => {
      if (!usingCloudExtras || !supabase || !user) {
        persistUserGuideContacts(localGuides.filter((c) => c.id !== contactId));
        return {
          ok: true,
          message: "Removed guide/host contact note from this browser.",
        };
      }

      const res = await deleteCloudGuideContact(supabase, user.id, contactId);
      if (res.ok) {
        setCloudGuides((prev) => prev.filter((c) => c.id !== contactId));
      }
      return res;
    },
    [localGuides, supabase, user, usingCloudExtras]
  );

  const toggleSafetyChecklistItem = useCallback(
    async (itemId: string): Promise<OptimisticSaveResult<string[]>> => {
      const current = safetyChecklistIds;
      const next = current.includes(itemId)
        ? current.filter((id) => id !== itemId)
        : [...current, itemId];

      if (!usingCloudExtras || !supabase || !user) {
        persistSafetyChecklistIds(next);
        return {
          ok: true,
          value: next,
          message: "Saved safety checklist state in this browser.",
        };
      }

      const res = await saveCloudSafetyChecklist(
        supabase,
        user.id,
        next,
        cloudChecklistUpdatedAt
      );
      if (res.ok && res.value) {
        setCloudChecklistIds(res.value);
        setCloudChecklistUpdatedAt(res.updatedAt ?? null);
        setCloudChecklistExists(true);
        setSafetyChecklistConflict(null);
      } else if (res.conflict && res.latestValue) {
        setSafetyChecklistConflict({
          latestChecklistIds: res.latestValue,
          latestUpdatedAt: res.latestUpdatedAt ?? null,
          pendingLocalChecklistIds: next,
          message: res.message,
        });
      }
      return res;
    },
    [
      cloudChecklistUpdatedAt,
      safetyChecklistIds,
      supabase,
      user,
      usingCloudExtras,
    ]
  );

  const resolveSafetyChecklistConflict = useCallback(
    async (
      choice: "use_cloud" | "overwrite_cloud"
    ): Promise<OptimisticSaveResult<string[]>> => {
      if (!safetyChecklistConflict) {
        return {
          ok: true,
          value: cloudChecklistIds,
          message: "No checklist conflict to resolve.",
        };
      }

      if (choice === "use_cloud") {
        setCloudChecklistIds(safetyChecklistConflict.latestChecklistIds);
        setCloudChecklistUpdatedAt(safetyChecklistConflict.latestUpdatedAt);
        setCloudChecklistExists(safetyChecklistConflict.latestUpdatedAt !== null);
        setSafetyChecklistConflict(null);
        return {
          ok: true,
          value: safetyChecklistConflict.latestChecklistIds,
          updatedAt: safetyChecklistConflict.latestUpdatedAt,
          message: "Loaded the latest safety checklist from your cloud account.",
        };
      }

      if (!supabase || !user) {
        return { ok: false, message: "Sign in to update cloud checklist." };
      }

      const res = await saveCloudSafetyChecklist(
        supabase,
        user.id,
        safetyChecklistConflict.pendingLocalChecklistIds,
        safetyChecklistConflict.latestUpdatedAt,
        true
      );
      if (res.ok && res.value) {
        setCloudChecklistIds(res.value);
        setCloudChecklistUpdatedAt(res.updatedAt ?? null);
        setCloudChecklistExists(true);
        setSafetyChecklistConflict(null);
      }
      return res;
    },
    [cloudChecklistIds, safetyChecklistConflict, supabase, user]
  );

  const savePersonalSafetyContact = useCallback(
    async (
      input: Omit<PersonalSafetyContact, "id" | "createdAt" | "updatedAt"> & {
        id?: string;
      }
    ): Promise<{ ok: boolean; message: string }> => {
      const label = input.label.trim();
      const contactDetail = input.contactDetail.trim();
      if (!label || !contactDetail) {
        return {
          ok: false,
          message: "Enter both a contact name/role and phone or detail.",
        };
      }

      if (!usingCloudExtras || !supabase || !user) {
        const nowIso = new Date().toISOString();
        if (input.id) {
          const next = localSafetyContacts.map((c) =>
            c.id === input.id
              ? {
                  ...c,
                  label,
                  contactDetail,
                  note: input.note.trim(),
                  updatedAt: nowIso,
                }
              : c
          );
          persistPersonalSafetyContacts(next);
          return {
            ok: true,
            message: `Updated personal contact "${label}" in this browser.`,
          };
        }

        const created: PersonalSafetyContact = {
          id: `pcontact-${Date.now()}`,
          label,
          contactDetail,
          note: input.note.trim(),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        persistPersonalSafetyContacts([created, ...localSafetyContacts]);
        return {
          ok: true,
          message: `Saved personal contact "${label}" locally in this browser.`,
        };
      }

      const res = await upsertCloudPersonalSafetyContact(supabase, user.id, input);
      if (res.ok && res.contact) {
        setCloudSafetyContacts((prev) =>
          input.id
            ? prev.map((c) => (c.id === res.contact!.id ? res.contact! : c))
            : [res.contact!, ...prev]
        );
      }
      return { ok: res.ok, message: res.message };
    },
    [localSafetyContacts, supabase, user, usingCloudExtras]
  );

  const removePersonalSafetyContact = useCallback(
    async (contactId: string): Promise<{ ok: boolean; message: string }> => {
      if (!usingCloudExtras || !supabase || !user) {
        persistPersonalSafetyContacts(
          localSafetyContacts.filter((c) => c.id !== contactId)
        );
        return { ok: true, message: "Removed personal contact from this browser." };
      }

      const res = await deleteCloudPersonalSafetyContact(
        supabase,
        user.id,
        contactId
      );
      if (res.ok) {
        setCloudSafetyContacts((prev) => prev.filter((c) => c.id !== contactId));
      }
      return res;
    },
    [localSafetyContacts, supabase, user, usingCloudExtras]
  );

  const importPendingLocalTrips = useCallback(async (): Promise<ImportLocalTripsResult> => {
    if (!supabase || !user) {
      return {
        importedCount: 0,
        skippedCount: 0,
        failedCount: 0,
        importedLocalIds: [],
        message: "Sign in to import local trips to your cloud account.",
      };
    }

    const res = await importLocalTripsToCloud(
      supabase,
      user.id,
      pendingLocalTrips,
      localSavedPlaceIds
    );

    if (res.importedLocalIds.length > 0) {
      markLocalTripsImported(user.id, res.importedLocalIds);
      setImportedLocalIds(loadImportedLocalIds(user.id));
    }

    await loadCloudDataForUser(user);
    return res;
  }, [
    loadCloudDataForUser,
    localSavedPlaceIds,
    pendingLocalTrips,
    supabase,
    user,
  ]);

  const importLocalExtras = useCallback(
    async (options: {
      importTrips: boolean;
      importExpenses: boolean;
      importBookings: boolean;
      importGuides: boolean;
      importSafetyContacts: boolean;
      importPreferences: boolean;
      importChecklist: boolean;
      overwritePreferencesConflict?: boolean;
      overwriteChecklistConflict?: boolean;
    }): Promise<ImportExtrasResult> => {
      if (!supabase || !user) {
        return {
          importedTrips: 0,
          importedExpenses: 0,
          importedBookings: 0,
          importedGuides: 0,
          importedSafetyContacts: 0,
          skippedCount: 0,
          deferredMissingTripCount: 0,
          failedCount: 0,
          importedTripLocalIds: [],
          importedExpenseLocalIds: [],
          importedBookingLocalIds: [],
          importedGuideLocalIds: [],
          importedSafetyContactLocalIds: [],
          message: "Sign in to import local records into your cloud account.",
        };
      }

      if (!extraCloudTablesReady) {
        return {
          importedTrips: 0,
          importedExpenses: 0,
          importedBookings: 0,
          importedGuides: 0,
          importedSafetyContacts: 0,
          skippedCount: 0,
          deferredMissingTripCount: 0,
          failedCount: 1,
          importedTripLocalIds: [],
          importedExpenseLocalIds: [],
          importedBookingLocalIds: [],
          importedGuideLocalIds: [],
          importedSafetyContactLocalIds: [],
          message:
            "Apply draft_ym2_sync_migration.sql in Supabase first before importing expenses, bookings, contacts, preferences, or checklist state.",
        };
      }

      const res = await importLocalExtrasToCloud(
        supabase,
        user.id,
        {
          pendingTrips: pendingLocalTrips,
          localTrips,
          localSavedPlaceIds,
          localExpenses: pendingExtraImports.expenses,
          localBookings: pendingExtraImports.bookings,
          localGuides: pendingExtraImports.guides,
          localSafetyContacts: pendingExtraImports.safetyContacts,
          localPreferences: localTravelPrefs,
          localChecklistIds,
          ...options,
        },
        async () => {
          const tripRes = await importLocalTripsToCloud(
            supabase,
            user.id,
            pendingLocalTrips,
            localSavedPlaceIds
          );
          return {
            importedLocalIds: tripRes.importedLocalIds,
            failedCount: tripRes.failedCount,
          };
        }
      );

      if (res.importedTripLocalIds.length > 0) {
        markLocalTripsImported(user.id, res.importedTripLocalIds);
        setImportedLocalIds(loadImportedLocalIds(user.id));
      }

      const nextExtrasMap = markExtraRecordsImported(user.id, {
        expenses: res.importedExpenseLocalIds,
        bookings: res.importedBookingLocalIds,
        guides: res.importedGuideLocalIds,
        safetyContacts: res.importedSafetyContactLocalIds,
      });
      setImportedExtrasMap(nextExtrasMap);

      await loadCloudDataForUser(user);

      if (res.preferencesConflict) {
        setTravelPreferencesConflict({
          latestValue: res.preferencesConflict.cloudValue,
          latestUpdatedAt: res.preferencesConflict.cloudUpdatedAt,
          pendingLocalDraft: {
            travelStyle: localTravelPrefs.travelStyle,
            budgetPreference: localTravelPrefs.budgetPreference,
            foodPreference: localTravelPrefs.foodPreference,
            interests: localTravelPrefs.interests,
          },
          message:
            "Your cloud account already has travel preferences. Choose whether to keep the cloud version or overwrite it with your browser preferences.",
        });
      }

      if (res.checklistConflict) {
        setSafetyChecklistConflict({
          latestChecklistIds: res.checklistConflict.cloudChecklistIds,
          latestUpdatedAt: res.checklistConflict.cloudUpdatedAt,
          pendingLocalChecklistIds: localChecklistIds,
          message:
            "Your cloud account already has a safety checklist. Choose whether to keep the cloud checklist or overwrite it with your browser checklist.",
        });
      }

      return res;
    },
    [
      extraCloudTablesReady,
      loadCloudDataForUser,
      localChecklistIds,
      localSavedPlaceIds,
      localTravelPrefs,
      localTrips,
      pendingExtraImports.bookings,
      pendingExtraImports.expenses,
      pendingExtraImports.guides,
      pendingExtraImports.safetyContacts,
      pendingLocalTrips,
      supabase,
      user,
    ]
  );

  const resetLocalDemo = useCallback(() => {
    resetDemoData();
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, [supabase]);

  const value: YatraMateContextValue = {
    supabaseConfigured,
    user,
    authLoading,
    syncMode,
    cloudLoading,
    cloudError,
    extraCloudTablesReady,
    extraCloudTablesNotice,
    extraStorageScope,
    trips,
    savedPlaceIds,
    profile,
    pendingLocalTrips,
    travelPreferences,
    travelPreferencesUpdatedAt: cloudTravelPrefsUpdatedAt,
    travelPreferencesExistsInCloud: cloudTravelPrefsExists,
    travelPreferencesConflict,
    customExpenses,
    bookingRecords,
    guideContacts,
    safetyChecklistIds,
    safetyChecklistUpdatedAt: cloudChecklistUpdatedAt,
    safetyChecklistExistsInCloud: cloudChecklistExists,
    safetyChecklistConflict,
    personalSafetyContacts,
    pendingExtraImports,
    saveTrip,
    removeTrip,
    toggleSavePlace,
    saveProfile,
    saveTravelPreferences,
    resolveTravelPreferencesConflict,
    saveExpense,
    removeExpense,
    saveBookingRecord,
    removeBookingRecord,
    saveGuideContact,
    removeGuideContact,
    toggleSafetyChecklistItem,
    resolveSafetyChecklistConflict,
    savePersonalSafetyContact,
    removePersonalSafetyContact,
    importPendingLocalTrips,
    importLocalExtras,
    refreshCloudData,
    resetLocalDemo,
    signOut,
  };

  return (
    <YatraMateContext.Provider value={value}>
      {children}
    </YatraMateContext.Provider>
  );
}

export function useYatraMate(): YatraMateContextValue {
  const ctx = useContext(YatraMateContext);
  if (!ctx) {
    throw new Error("useYatraMate must be used within YatraMateProvider.");
  }
  return ctx;
}
