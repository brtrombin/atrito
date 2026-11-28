import type { ApiRequest, ApiResponse } from '../../server/supabase.js';

export default async function handler(_req: ApiRequest, res: ApiResponse) {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  try {
    const { adminClient } = await import('../../server/supabase.js');
    const { error } = await adminClient().from('editorial_rules').select('id').limit(1);
    if (error) throw error;
    res.statusCode = 200;
    return res.end(JSON.stringify({ ok: true, service: 'atrito-api', database: 'connected' }));
  } catch (error) {
    console.error('atrito.health.failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message.slice(0, 240) : 'Unknown failure',
    });
    res.statusCode = 503;
    return res.end(JSON.stringify({ ok: false, service: 'atrito-api', database: 'unavailable' }));
  }
}
