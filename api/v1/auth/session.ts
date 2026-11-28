import type { ApiRequest, ApiResponse } from '../../../server/supabase';
import { hasValidSession } from '../../../server/auth';

export default function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }
  res.statusCode = 200;
  return res.end(JSON.stringify({ authenticated: hasValidSession(req) }));
}
