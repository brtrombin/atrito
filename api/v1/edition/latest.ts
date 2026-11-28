import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';
import { authenticatedUser } from '../../../server/auth.js';
import { adminClient } from '../../../server/supabase.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'private, no-store');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }
  const user = await authenticatedUser(req, res);
  if (!user) return;

  try {
    const db = adminClient();
    const { data, error } = await db
      .from('editions')
      .select('id, issue_date, status, intro, published_at, edition_articles(section,position,summary,translated_title,original_title,reading_minutes,articles(id,canonical_url,title,source_name,published_at,kind,metadata)),edition_events(position,editorial_note,cultural_events(id,title,starts_on,ends_on,starts_at,venue,address,category,price_text,description,url,source_name,confidence,status)),edition_personal_events(position,personal_events(id,title,starts_at,ends_at,event_date,location,notes))')
      .eq('user_id', user.id)
      .in('status', ['published', 'partial'])
      .order('issue_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    const rows = (data?.edition_articles ?? []) as Array<Record<string, unknown>>;
    const articleIds = [...new Set(rows.map(row => {
      const article = row.articles as Record<string, unknown> | null;
      return typeof article?.id === 'string' ? article.id : null;
    }).filter((id): id is string => id !== null))];
    const ratings = new Map<string, number>();
    if (articleIds.length) {
      const { data: feedbackRows, error: feedbackError } = await db
        .from('article_feedback')
        .select('article_id,rating')
        .eq('user_id', user.id)
        .in('article_id', articleIds);
      if (feedbackError) throw feedbackError;
      for (const feedback of feedbackRows ?? []) ratings.set(feedback.article_id, feedback.rating);
    }
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const { data: workflowRun, error: workflowError } = await db.from('workflow_runs')
      .select('status,started_at,finished_at')
      .eq('user_id', user.id)
      .eq('issue_date', data?.issue_date ?? today)
      .maybeSingle();
    if (workflowError) throw workflowError;
    const events = ((data?.edition_events ?? []) as Array<Record<string, unknown>>)
      .sort((a, b) => Number(a.position) - Number(b.position))
      .map(row => ({
        ...(row.cultural_events as Record<string, unknown> | null),
        editorial_note: row.editorial_note ?? null,
      }));
    const personalEvents = ((data?.edition_personal_events ?? []) as Array<Record<string, unknown>>)
      .sort((a, b) => Number(a.position) - Number(b.position))
      .map(row => row.personal_events as Record<string, unknown> | null)
      .filter((event): event is Record<string, unknown> => event !== null);
    const articles = rows
      .sort((a, b) => Number(a.position) - Number(b.position))
      .map(row => {
        const article = row.articles as Record<string, unknown> | null;
        const metadata = article?.metadata as Record<string, unknown> | null;
        return {
          id: article?.id,
          rating: typeof article?.id === 'string' ? ratings.get(article.id) ?? null : null,
          canonical_url: article?.canonical_url,
          title: row.translated_title || article?.title,
          original_title: row.original_title || null,
          original_language: metadata?.original_language || null,
          reading_summary: metadata?.reading_summary || null,
          image_url: metadata?.hero_image_url || null,
          image_alt: metadata?.image_alt || '',
          editorial_body: metadata?.editorial_body || null,
          source_name: article?.source_name,
          section: row.section,
          summary: row.summary,
          reading_minutes: row.reading_minutes,
          published_at: article?.published_at,
        };
      });
    res.statusCode = 200;
    res.setHeader('cache-control', 'private, no-store');
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ edition: data ? { id: data.id, issue_date: data.issue_date, status: data.status, intro: data.intro, published_at: data.published_at, articles, events, personal_events: personalEvents } : null, workflow: workflowRun ? { status: workflowRun.status, started_at: workflowRun.started_at, finished_at: workflowRun.finished_at } : null }));
  } catch {
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'edition_unavailable' }));
  }
}
