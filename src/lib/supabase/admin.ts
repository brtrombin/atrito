import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    || process.env.VITE_SUPABASE_SECRET_KEY
    || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY
    || "";
  if (!url || !key) throw new Error("Credenciais administrativas do Supabase não configuradas.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
