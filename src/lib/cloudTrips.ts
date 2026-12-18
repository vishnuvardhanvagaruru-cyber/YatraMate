import type { SupabaseClient } from "@supabase/supabase-js";
import { validateAndNormalizeTrip } from "@/lib/validation";
import type { ItineraryDay, Trip } from "@/types/travel";

interface Ym2TripRow {
  id: string;
  user_id: string;
  destination: string;
  start_date: string;
  days: number;
  travelers: number;
  budget: number | string;
  itinerary: ItineraryDay[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface SaveCloudTripResult {
  ok: boolean;
  trip?: Trip;
  conflict?: boolean;
  deleted?: boolean;
  latestTrip?: Trip;
  errorCode?: string;
  message: string;
}

export interface ImportLocalTripsResult {
  importedCount: number;
  skippedCount: number;
  failedCount: number;
  importedLocalIds: string[];
  message: string;
}

function rowToTrip(row: Ym2TripRow): Trip {
  return {
    id: row.id,
    destination: row.destination,
    startDate: row.start_date,
    days: row.days,
    travelers: row.travelers,
    budget: Number(row.budget) || 0,
    itinerary: Array.isArray(row.itinerary) ? row.itinerary : [],
    version: row.version ?? 1,
    isSaved: true,
    updatedAt: row.updated_at,
  };
}

/**
 * Generates a deterministic UUID from (userId, localTripId) so retrying a local-to-cloud
 * import never inserts duplicate rows into ym2_trips.
 */
export async function deriveDeterministicTripUuid(
  userId: string,
  localTripId: string
): Promise<string> {
  const input = new TextEncoder().encode(`yatramate-v2:import:${userId}:${localTripId}`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", input);
  const bytes = new Uint8Array(hashBuffer).slice(0, 16);

  // Set RFC 4122 version 4 & variant 1 bits so Postgres uuid column accepts it cleanly
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export async function ensureYm2Profile(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  const { data } = await supabase
    .from("ym2_profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();

  if (!data) {
    await supabase.from("ym2_profiles").insert({ id: userId });
  }
}

export async function fetchCloudTrips(
  supabase: SupabaseClient,
  userId: string
): Promise<{ trips: Trip[]; error?: string }> {
  const { data, error } = await supabase
    .from("ym2_trips")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) {
    return { trips: [], error: error.message };
  }

  const rows = (data ?? []) as Ym2TripRow[];
  return { trips: rows.map(rowToTrip) };
}

export async function insertCloudTrip(
  supabase: SupabaseClient,
  userId: string,
  trip: Trip,
  explicitId?: string
): Promise<SaveCloudTripResult> {
  const validation = validateAndNormalizeTrip(trip);
  if (!validation.valid || !validation.normalizedTrip) {
    return {
      ok: false,
      message: validation.errors[0] ?? "Trip validation failed.",
    };
  }

  const normalized = validation.normalizedTrip;
  const payload: Record<string, unknown> = {
    user_id: userId,
    destination: normalized.destination,
    start_date: normalized.startDate,
    days: normalized.days,
    travelers: normalized.travelers,
    budget: normalized.budget,
    itinerary: normalized.itinerary,
  };
  if (explicitId) {
    payload.id = explicitId;
  }

  const { data, error } = await supabase
    .from("ym2_trips")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    return {
      ok: false,
      errorCode: error.code,
      message: error.message,
    };
  }

  return {
    ok: true,
    trip: rowToTrip(data as Ym2TripRow),
    message: `Saved "${normalized.destination}" to your cloud account.`,
  };
}

/**
 * Updates an existing trip using both `id` and `version` (never upsert).
 * Returns conflict=true if another device already saved a newer version.
 */
export async function updateCloudTrip(
  supabase: SupabaseClient,
  userId: string,
  trip: Trip
): Promise<SaveCloudTripResult> {
  const validation = validateAndNormalizeTrip(trip);
  if (!validation.valid || !validation.normalizedTrip) {
    return {
      ok: false,
      message: validation.errors[0] ?? "Trip validation failed.",
    };
  }

  const normalized = validation.normalizedTrip;
  const expectedVersion = normalized.version;

  const { data, error } = await supabase
    .from("ym2_trips")
    .update({
      start_date: normalized.startDate,
      days: normalized.days,
      travelers: normalized.travelers,
      budget: normalized.budget,
      itinerary: normalized.itinerary,
    })
    .eq("id", normalized.id)
    .eq("user_id", userId)
    .eq("version", expectedVersion)
    .select("*")
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      errorCode: error.code,
      message: error.message,
    };
  }

  if (!data) {
    const { data: latestRow } = await supabase
      .from("ym2_trips")
      .select("*")
      .eq("id", normalized.id)
      .eq("user_id", userId)
      .maybeSingle();

    if (latestRow) {
      return {
        ok: false,
        conflict: true,
        latestTrip: rowToTrip(latestRow as Ym2TripRow),
        message:
          "This trip was updated on another device. Reload the latest cloud version before saving your edits.",
      };
    }

    return {
      ok: false,
      deleted: true,
      message: "This trip was deleted on another device.",
    };
  }

  const updated = rowToTrip(data as Ym2TripRow);
  return {
    ok: true,
    trip: updated,
    message: `Saved "${updated.destination}" (v${updated.version}) to your cloud account.`,
  };
}

export async function deleteCloudTrip(
  supabase: SupabaseClient,
  userId: string,
  tripId: string
): Promise<{ ok: boolean; message: string }> {
  const { error } = await supabase
    .from("ym2_trips")
    .delete()
    .eq("id", tripId)
    .eq("user_id", userId);
  if (error) {
    return { ok: false, message: error.message };
  }
  return { ok: true, message: "Deleted trip from your cloud account." };
}

export async function fetchCloudSavedPlaceIds(
  supabase: SupabaseClient,
  userId: string
): Promise<{ placeIds: string[]; error?: string }> {
  const { data, error } = await supabase
    .from("ym2_saved_places")
    .select("place_id")
    .eq("user_id", userId);

  if (error) {
    return { placeIds: [], error: error.message };
  }

  const rows = (data ?? []) as Array<{ place_id: string }>;
  return { placeIds: rows.map((r) => r.place_id) };
}

export async function setCloudPlaceSaved(
  supabase: SupabaseClient,
  userId: string,
  placeId: string,
  shouldSave: boolean
): Promise<{ ok: boolean; message?: string }> {
  if (shouldSave) {
    const { error } = await supabase
      .from("ym2_saved_places")
      .insert({ user_id: userId, place_id: placeId });

    // Ignore duplicate key error (already saved)
    if (error && error.code !== "23505") {
      return { ok: false, message: error.message };
    }
    return { ok: true };
  }

  const { error } = await supabase
    .from("ym2_saved_places")
    .delete()
    .eq("user_id", userId)
    .eq("place_id", placeId);

  if (error) {
    return { ok: false, message: error.message };
  }
  return { ok: true };
}

/**
 * Safely imports local trips into ym2_trips using deterministic UUIDs and INSERT-only
 * semantics, so retrying after a failure never creates duplicates or overwrites cloud edits.
 */
export async function importLocalTripsToCloud(
  supabase: SupabaseClient,
  userId: string,
  localTrips: Trip[],
  localSavedPlaceIds: string[]
): Promise<ImportLocalTripsResult> {
  const { data: existingRows, error: fetchError } = await supabase
    .from("ym2_trips")
    .select("id")
    .eq("user_id", userId);

  if (fetchError) {
    return {
      importedCount: 0,
      skippedCount: 0,
      failedCount: localTrips.length,
      importedLocalIds: [],
      message: `Could not check existing cloud trips: ${fetchError.message}`,
    };
  }

  const existingIds = new Set(
    ((existingRows ?? []) as Array<{ id: string }>).map((row) => row.id)
  );

  let importedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  const importedLocalIds: string[] = [];

  for (const localTrip of localTrips) {
    const cloudId = await deriveDeterministicTripUuid(userId, localTrip.id);
    if (existingIds.has(cloudId)) {
      skippedCount += 1;
      importedLocalIds.push(localTrip.id);
      continue;
    }

    const result = await insertCloudTrip(supabase, userId, localTrip, cloudId);
    if (result.ok) {
      importedCount += 1;
      existingIds.add(cloudId);
      importedLocalIds.push(localTrip.id);
    } else if (result.errorCode === "23505") {
      // Already inserted in a prior attempt/tab -> idempotent skip
      skippedCount += 1;
      existingIds.add(cloudId);
      importedLocalIds.push(localTrip.id);
    } else {
      failedCount += 1;
    }
  }

  for (const placeId of localSavedPlaceIds) {
    await setCloudPlaceSaved(supabase, userId, placeId, true);
  }

  const summaryParts: string[] = [];
  if (importedCount > 0) {
    summaryParts.push(
      `Imported ${importedCount} local ${importedCount === 1 ? "trip" : "trips"}`
    );
  }
  if (skippedCount > 0) {
    summaryParts.push(`${skippedCount} already in cloud`);
  }
  if (failedCount > 0) {
    summaryParts.push(`${failedCount} failed (safe to retry)`);
  }

  return {
    importedCount,
    skippedCount,
    failedCount,
    importedLocalIds,
    message:
      summaryParts.length > 0
        ? `${summaryParts.join(" · ")}.`
        : "No local trips needed importing.",
  };
}
