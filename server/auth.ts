import type { User } from '@supabase/supabase-js';
import type { ApiRequest, ApiResponse } from './supabase.js';
import { adminClient } from './supabase.js';

export async function authenticatedUser(req: ApiRequest, res: ApiResponse): Promise<User | null> {
  const header = req.headers.authorization;
  const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    res.statusCode = 401;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'unauthorized' }));
    return null;
  }
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data.user) {
    res.statusCode = 401;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'unauthorized' }));
    return null;
  }
  return data.user;
}
