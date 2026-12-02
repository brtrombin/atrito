import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createServerSupabaseClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const key = process.env.SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_VITE_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_VITE_SUPABASE_ANON_KEY
    || "";
  if (!url || !key) throw new Error("Supabase não está configurado.");

  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: values => {
        try { values.forEach(({ name, value, options }) => store.set(name, value, options)); }
        catch { /* Server Components não podem gravar cookies. */ }
      }
    }
  });
}
