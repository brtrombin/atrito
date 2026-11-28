import type { ApiRequest, ApiResponse } from '../../../server/supabase';
import { clearSessionCookie } from '../../../server/auth';

export default function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'POST');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }
  clearSessionCookie(res);
  res.statusCode = 200;
  return res.end(JSON.stringify({ authenticated: false }));
}
