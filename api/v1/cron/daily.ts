import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET, POST');
    res.end(JSON.stringify({ error: 'method_not_allowed' }));
    return;
  }

  const host = process.env.VERCEL_URL ?? '';
  if (!/^[a-z0-9-]+\.vercel\.app$/i.test(host)) {
    res.statusCode = 503;
    res.end(JSON.stringify({ error: 'edition_generation_unavailable' }));
    return;
  }

  try {
    const upstream = await fetch(`https://${host}/api/internal/cron/daily`, {
      method: req.method,
      headers: { authorization: typeof req.headers.authorization === 'string' ? req.headers.authorization : '' },
      signal: AbortSignal.timeout(10000),
    });
    const body = await upstream.text();
    res.statusCode = upstream.status;
    res.end(body);
  } catch (error) {
    console.error('atrito.cron.proxy_failed', { name: error instanceof Error ? error.name : 'UnknownError' });
    res.statusCode = 503;
    res.end(JSON.stringify({ error: 'edition_generation_unavailable' }));
  }
}
