import { createClient } from '@supabase/supabase-js';
import { hasSupabaseEnv, supabaseKey, supabaseUrl } from './supabaseEnv';

export { hasSupabaseEnv };

if (!hasSupabaseEnv) {
  console.warn(
    'Supabase environment variables are missing. Public pages will still load, but comments and admin features are disabled until VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured.',
  );
}

export const supabase = hasSupabaseEnv
  ? createClient(supabaseUrl, supabaseKey)
  : null;
