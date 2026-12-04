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
  deleteLocalTrip,
  getServerProfileSnapshot,
  getServerSavedPlaceIdsSnapshot,
  getServerTripsSnapshot,
  loadDemoProfile,
  loadImportedLocalIds,
  loadSavedPlaceIds,
  loadTrips,
  markLocalTripsImported,
  persistDemoProfile,
  persistSavedPlaceIds,
  resetDemoData,
  saveLocalTrip,
  subscribeToStorage,
} from "@/lib/storage";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/config";
import type { Trip, UserProfile } from "@/types/travel";

interface YatraMateContextValue {
  supabaseConfigured: boolean;
  user: User | null;
  authLoading: boolean;
  syncMode: "cloud" | "demo";
  cloudLoading: boolean;
  cloudError: string | null;
  trips: Trip[];
  savedPlaceIds: string[];
  profile: UserProfile;
  pendingLocalTrips: Trip[];
  saveTrip: (trip: Trip) => Promise<SaveCloudTripResult>;
  removeTrip: (tripId: string) => Promise<{ ok: boolean; message: string }>;
  toggleSavePlace: (placeId: string) => Promise<{ ok: boolean; message?: string }>;
  saveProfile: (input: {
    displayName: string;
    defaultTravelers: number;
  }) => Promise<{ ok: boolean; message: string }>;
  importPendingLocalTrips: () => Promise<ImportLocalTripsResult>;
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

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(supabaseConfigured);
  const [cloudLoading, setCloudLoading] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudTrips, setCloudTrips] = useState<Trip[]>([]);
  const [cloudSavedPlaceIds, setCloudSavedPlaceIds] = useState<string[]>([]);
  const [cloudProfile, setCloudProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [importedLocalIds, setImportedLocalIds] = useState<string[]>([]);

  const loadCloudDataForUser = useCallback(
    async (activeUser: User) => {
      if (!supabase) return;
      setCloudLoading(true);
      setCloudError(null);

      try {
        const [tripsRes, savedRes, profileRes] = await Promise.all([
          fetchCloudTrips(supabase),
          fetchCloudSavedPlaceIds(supabase),
          fetchCloudProfile(supabase, activeUser.id),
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

        setImportedLocalIds(loadImportedLocalIds(activeUser.id));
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
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [loadCloudDataForUser, supabase]);

  const syncMode: "cloud" | "demo" =
    supabaseConfigured && user ? "cloud" : "demo";

  const trips = syncMode === "cloud" ? cloudTrips : localTrips;
  const savedPlaceIds =
    syncMode === "cloud" ? cloudSavedPlaceIds : localSavedPlaceIds;
  const profile = syncMode === "cloud" ? cloudProfile : localProfile;

  const pendingLocalTrips = useMemo(() => {
    if (syncMode !== "cloud") return [];
    const importedSet = new Set(importedLocalIds);
    return localTrips.filter((t) => !importedSet.has(t.id));
  }, [importedLocalIds, localTrips, syncMode]);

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

      const result = await updateCloudTrip(supabase, trip);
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

      const res = await deleteCloudTrip(supabase, tripId);
      if (res.ok) {
        setCloudTrips((prev) => prev.filter((t) => t.id !== tripId));
      }
      return res;
    },
    [localTrips, supabase, syncMode, user]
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
    trips,
    savedPlaceIds,
    profile,
    pendingLocalTrips,
    saveTrip,
    removeTrip,
    toggleSavePlace,
    saveProfile,
    importPendingLocalTrips,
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
