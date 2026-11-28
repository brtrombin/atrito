import { createClient } from '@supabase/supabase-js';
import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'POST');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }

  const url = process.env.VITE_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_VITE_SUPABASE_PUBLISHABLE_KEY;
  const sharedEmail = process.env.ATRI_TO_SHARED_LOGIN_EMAIL;
  if (!url || !publishableKey || !sharedEmail) {
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: 'access_not_configured' }));
  }

  let body: { password?: unknown } | undefined;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body as typeof body;
  } catch {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'invalid_json' }));
  }
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password || password.length > 256) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'invalid_password' }));
  }

  const auth = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await auth.auth.signInWithPassword({ email: sharedEmail, password });
  if (error || !data.session) {
    res.statusCode = error?.status === 429 ? 429 : 401;
    return res.end(JSON.stringify({ error: error?.status === 429 ? 'too_many_attempts' : 'invalid_credentials' }));
  }

  res.statusCode = 200;
  return res.end(JSON.stringify({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  }));
}
