import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserProfile } from "@/types/travel";

interface Ym2ProfileRow {
  id: string;
  display_name: string | null;
  default_travelers: number;
  updated_at: string;
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  displayName: "",
  defaultTravelers: 2,
  updatedAt: "2026-12-01T10:00:00.000Z",
};

function rowToProfile(row: Ym2ProfileRow): UserProfile {
  return {
    displayName: row.display_name ?? "",
    defaultTravelers: Math.max(1, Math.min(20, row.default_travelers ?? 2)),
    updatedAt: row.updated_at,
  };
}

export async function fetchCloudProfile(
  supabase: SupabaseClient,
  userId: string
): Promise<{ profile: UserProfile; error?: string }> {
  const { data, error } = await supabase
    .from("ym2_profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    return { profile: DEFAULT_USER_PROFILE, error: error.message };
  }

  if (!data) {
    const { data: inserted, error: insertError } = await supabase
      .from("ym2_profiles")
      .insert({ id: userId })
      .select("*")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        const { data: retryData, error: retryError } = await supabase
          .from("ym2_profiles")
          .select("*")
          .eq("id", userId)
          .maybeSingle();

        if (!retryError && retryData) {
          return { profile: rowToProfile(retryData as Ym2ProfileRow) };
        }
      }
      return { profile: DEFAULT_USER_PROFILE, error: insertError.message };
    }
    return { profile: rowToProfile(inserted as Ym2ProfileRow) };
  }

  return { profile: rowToProfile(data as Ym2ProfileRow) };
}

export async function saveCloudProfile(
  supabase: SupabaseClient,
  userId: string,
  input: { displayName: string; defaultTravelers: number }
): Promise<{ ok: boolean; profile?: UserProfile; message: string }> {
  const trimmedName = input.displayName.trim().slice(0, 80);
  const parsedTravelers = Math.floor(Number(input.defaultTravelers));

  if (!Number.isFinite(parsedTravelers) || parsedTravelers < 1 || parsedTravelers > 20) {
    return {
      ok: false,
      message: "Default travelers must be between 1 and 20.",
    };
  }

  const { data: existing } = await supabase
    .from("ym2_profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();

  const payload = {
    display_name: trimmedName.length > 0 ? trimmedName : null,
    default_travelers: parsedTravelers,
  };

  if (!existing) {
    const { data, error } = await supabase
      .from("ym2_profiles")
      .insert({ id: userId, ...payload })
      .select("*")
      .single();

    if (error) {
      return { ok: false, message: error.message };
    }

    return {
      ok: true,
      profile: rowToProfile(data as Ym2ProfileRow),
      message: "Saved your profile to your cloud account.",
    };
  }

  const { data, error } = await supabase
    .from("ym2_profiles")
    .update(payload)
    .eq("id", userId)
    .select("*")
    .single();

  if (error) {
    return { ok: false, message: error.message };
  }

  return {
    ok: true,
    profile: rowToProfile(data as Ym2ProfileRow),
    message: "Updated your cloud profile preferences.",
  };
}
