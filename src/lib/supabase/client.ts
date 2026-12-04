import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/config";

let cachedBrowserClient: SupabaseClient | null = null;

export function getBrowserSupabaseClient(): SupabaseClient | null {
  const { url, publishableKey, isConfigured } = getSupabaseEnv();
  if (!isConfigured || !url || !publishableKey) {
    return null;
  }

  if (!cachedBrowserClient) {
    cachedBrowserClient = createBrowserClient(url, publishableKey);
  }
  return cachedBrowserClient;
}
