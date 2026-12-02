import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function getUser() {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();
  return error ? null : data.user;
}
