import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';
import { authenticatedUser } from '../../../server/auth.js';
import { adminClient } from '../../../server/supabase.js';

function canonicalUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    url.hash = '';
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/$/, '');
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid)/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return null;
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'POST');
    return res.end();
  }
  const user = await authenticatedUser(req, res);
  if (!user) return;
  let body: { url?: string; rating?: number } | undefined;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body as typeof body;
  } catch {
    res.statusCode = 400;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'invalid_json' }));
  }
  const url = typeof body?.url === 'string' ? canonicalUrl(body.url) : null;
  const rating = body?.rating;
  if (!url || !Number.isInteger(rating) || (rating as number) < 0 || (rating as number) > 5) {
    res.statusCode = 400;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'invalid_feedback' }));
  }
  try {
    const db = adminClient();
    const { data: article, error: lookupError } = await db
      .from('articles')
      .select('id')
      .eq('canonical_url', url)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!article) {
      res.statusCode = 404;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ error: 'article_not_found' }));
    }
    const { error } = await db.from('article_feedback').upsert({
      user_id: user.id,
      article_id: article.id,
      rating,
    }, { onConflict: 'user_id,article_id' });
    if (error) throw error;
    res.statusCode = 200;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ saved: true }));
  } catch {
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'feedback_unavailable' }));
  }
}
