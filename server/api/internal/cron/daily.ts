import { timingSafeEqual } from 'node:crypto';
import { createError, defineEventHandler } from 'h3';
import { start } from 'workflow/api';
import { dailyEditionWorkflow } from '../../../../workflows/daily-edition.js';
import type { ApiRequest, ApiResponse } from '../../../../server/supabase.js';
import { adminClient } from '../../../../server/supabase.js';

function validSecret(req: ApiRequest) {
  const expected = process.env.CRON_SECRET;
  const header = req.headers.authorization ?? '';
  const supplied = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!expected || !supplied) return false;
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function issueDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export default defineEventHandler(async (event) => {
  const req = event.node?.req as ApiRequest | undefined;
  const res = event.node?.res as ApiResponse | undefined;
  if (!req || !res) throw createError({ statusCode: 500, statusMessage: 'request_unavailable' });
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET, POST');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }

  const cronRequest = validSecret(req);
  if (!cronRequest) {
    res.statusCode = 401;
    return res.end(JSON.stringify({ error: 'unauthorized' }));
  }

  try {
    const date = issueDate();
    const db = adminClient();
    let userId: string | null = null;
    if (!userId) {
      const email = process.env.ATRI_TO_SHARED_LOGIN_EMAIL?.trim().toLowerCase();
      if (email) {
        const { data, error } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
        if (error) throw error;
        userId = data.users.find(candidate => candidate.email?.toLowerCase() === email)?.id ?? null;
      }
    }

    if (userId) {
      if (cronRequest) {
        const { data: edition, error: editionError } = await db.from('editions').select('id,status')
          .eq('user_id', userId).eq('issue_date', date).maybeSingle();
        if (editionError) throw editionError;
        if (edition && ['published', 'partial'].includes(String(edition.status))) {
          res.statusCode = 200;
          return res.end(JSON.stringify({ started: false, already_published: true, issue_date: date }));
        }
      }
      const { data: activeRun, error } = await db.from('workflow_runs').select('status,started_at')
        .eq('user_id', userId).eq('issue_date', date).maybeSingle();
      if (error) throw error;
      const startedAt = activeRun?.started_at ? new Date(activeRun.started_at).getTime() : 0;
      const stillFresh = activeRun?.status === 'running' && Number.isFinite(startedAt)
        && Date.now() - startedAt < 15 * 60 * 1000;
      if (stillFresh) {
        res.statusCode = cronRequest ? 202 : 409;
        return res.end(JSON.stringify({ started: false, in_progress: true, issue_date: date }));
      }
      if (activeRun?.status === 'running') {
        const { error: expireError } = await db.from('workflow_runs').update({
          status: 'failed', current_step: 'failed', finished_at: new Date().toISOString(),
          error_summary: 'Run expired without reporting a final status.',
        }).eq('user_id', userId).eq('issue_date', date).eq('status', 'running');
        if (expireError) throw expireError;
      }
    }

    const run = await start(dailyEditionWorkflow, [date]);
    res.statusCode = 202;
    return res.end(JSON.stringify({ started: true, issue_date: date, run_id: run.runId }));
  } catch (error) {
    console.error('atrito.cron.start_failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: 'edition_generation_unavailable' }));
  }
});
