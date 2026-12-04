export function getSupabaseEnv(): {
  url: string | null;
  publishableKey: string | null;
  isConfigured: boolean;
} {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    null;

  return {
    url,
    publishableKey,
    isConfigured: Boolean(url && publishableKey),
  };
}
