import type { ApiRequest, ApiResponse } from '../../../server/supabase';
import {
  clearLoginFailures,
  isLoginRateLimited,
  passwordIsValid,
  recordLoginFailure,
  setSessionCookie,
} from '../../../server/auth';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'POST');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }
  if (isLoginRateLimited(req)) {
    res.statusCode = 429;
    return res.end(JSON.stringify({ error: 'too_many_attempts' }));
  }
  if (!process.env.ATRI_TO_ACCESS_PASSWORD || !process.env.ATRI_TO_SESSION_SECRET || !process.env.ATRI_TO_OWNER_USER_ID) {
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
  if (!password || password.length > 256 || !passwordIsValid(password)) {
    recordLoginFailure(req);
    res.statusCode = 401;
    return res.end(JSON.stringify({ error: 'invalid_password' }));
  }
  clearLoginFailures(req);
  setSessionCookie(res);
  res.statusCode = 200;
  return res.end(JSON.stringify({ authenticated: true }));
}
