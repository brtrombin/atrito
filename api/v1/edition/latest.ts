import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';
import { start } from 'workflow/api';
import { dailyEditionWorkflow } from '../../../workflows/daily-edition.js';
import { authenticatedUser } from '../../../server/auth.js';
import { adminClient } from '../../../server/supabase.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'private, no-store');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET, POST');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }
  const user = await authenticatedUser(req, res);
  if (!user) return;

  if (req.method === 'POST') {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    const issueDate = `${values.year}-${values.month}-${values.day}`;
    try {
      const { data: activeRun, error: runError } = await adminClient().from('workflow_runs')
        .select('status,started_at')
        .eq('user_id', user.id)
        .eq('issue_date', issueDate)
        .maybeSingle();
      if (runError) throw runError;
      const startedAt = activeRun?.started_at ? new Date(activeRun.started_at).getTime() : 0;
      const stillFresh = activeRun?.status === 'running' && Number.isFinite(startedAt)
        && Date.now() - startedAt < 60 * 60 * 1000;
      if (stillFresh) {
        res.statusCode = 409;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ error: 'edition_refresh_in_progress', issue_date: issueDate }));
      }
      const run = await start(dailyEditionWorkflow, [issueDate]);
      res.statusCode = 202;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ started: true, issue_date: issueDate, run_id: run.runId }));
    } catch (error) {
      console.error('atrito.edition.refresh_failed', { name: error instanceof Error ? error.name : 'UnknownError', message: error instanceof Error ? error.message.slice(0, 240) : 'no_message' });
      res.statusCode = 503;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ error: 'edition_generation_unavailable' }));
    }
  }

  try {
    const db = adminClient();
    const { data, error } = await db
      .from('editions')
      .select('id, issue_date, status, intro, edition_articles(section,position,summary,translated_title,original_title,reading_minutes,articles(id,canonical_url,title,source_name,published_at,kind,metadata)),edition_events(position,editorial_note,cultural_events(id,title,starts_on,ends_on,starts_at,venue,address,category,price_text,description,url,source_name,confidence,status)),edition_personal_events(position,personal_events(id,title,starts_at,ends_at,event_date,location,notes))')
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
    res.end(JSON.stringify({ edition: data ? { id: data.id, issue_date: data.issue_date, status: data.status, intro: data.intro, articles, events, personal_events: personalEvents } : null }));
  } catch {
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'edition_unavailable' }));
  }
}
