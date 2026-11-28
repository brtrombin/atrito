import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';
import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';
import { adminClient } from '../../../server/supabase.js';
import { deriveSupabasePassword } from '../../../server/shared-auth.js';

function matchesSharedPassword(supplied: string, expected: string) {
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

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
  const sharedEmail = process.env.ATRI_TO_SHARED_LOGIN_EMAIL?.trim().toLowerCase();
  const sharedPassword = process.env.ATRI_TO_SHARED_LOGIN_PASSWORD;
  if (!url || !publishableKey || !sharedEmail || !sharedPassword) {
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
  const supplied = typeof body?.password === 'string' ? body.password : '';
  if (!supplied || supplied.length > 256) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'invalid_password' }));
  }
  if (!matchesSharedPassword(supplied, sharedPassword)) {
    res.statusCode = 401;
    return res.end(JSON.stringify({ error: 'invalid_credentials' }));
  }

  try {
    const admin = adminClient();
    const supabaseServerKey = process.env.VITE_SUPABASE_SECRET_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || '';
    const supabasePassword = deriveSupabasePassword(sharedEmail, sharedPassword, supabaseServerKey);
    const { data: page, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) throw listError;
    let account = page.users.find(user => user.email?.toLowerCase() === sharedEmail);
    if (!account) {
      const { data, error } = await admin.auth.admin.createUser({
        email: sharedEmail,
        password: supabasePassword,
        email_confirm: true,
      });
      if (error) throw error;
      account = data.user;
    } else {
      const { data, error } = await admin.auth.admin.updateUserById(account.id, { password: supabasePassword });
      if (error) throw error;
      account = data.user;
    }

    const { error: profileError } = await admin.from('profiles').upsert({
      id: account.id, locale: 'pt-BR', timezone: 'America/Sao_Paulo',
    }, { onConflict: 'id' });
    if (profileError) throw profileError;

    const auth = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await auth.auth.signInWithPassword({
      email: sharedEmail, password: supabasePassword,
    });
    if (error || !data.session) throw error ?? new Error('Supabase session was not created.');

    res.statusCode = 200;
    return res.end(JSON.stringify({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    }));
  } catch (error) {
    console.error('atrito.auth.login_failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message.slice(0, 160) : 'Unknown failure',
    });
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: 'access_unavailable' }));
  }
}
