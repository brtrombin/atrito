import { createClient } from '@supabase/supabase-js';

export function adminClient() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_SECRET_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase server credentials are not configured.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type ApiRequest = import('node:http').IncomingMessage & { body?: unknown };
export type ApiResponse = import('node:http').ServerResponse;
