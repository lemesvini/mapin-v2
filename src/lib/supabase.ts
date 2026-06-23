// supabase-js needs a working URL implementation in React Native; this polyfill
// must be imported before createClient. (`/auto` installs it globally.)
import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY in .env",
  );
}

// This app has no auth — it talks to Supabase with the publishable (anon) key
// under RLS. So we deliberately skip the quickstart's AsyncStorage/session
// machinery: no persisted session, no token refresh, nothing to store.
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});
