import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { authStorage } from "./authStorage";
import { ENV, HAS_SUPABASE } from "./env";

function createSupabaseClient(): SupabaseClient | null {
  if (!HAS_SUPABASE) return null;
  try {
    return createClient(ENV.SUPABASE_URL, ENV.SUPABASE_ANON_KEY, {
      auth: {
        storage: authStorage,
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  } catch {
    return null;
  }
}

export const supabase = createSupabaseClient();
export const IS_SUPABASE_CONFIGURED = supabase !== null;
