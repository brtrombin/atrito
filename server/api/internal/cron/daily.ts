import { timingSafeEqual } from 'node:crypto';
import { createError, defineEventHandler, setResponseHeader, setResponseStatus } from 'nitro/h3';
import { start } from 'workflow/api';
import { dailyEditionWorkflow } from '../../../../workflows/daily-edition.js';
import { adminClient } from '../../../../server/supabase.js';

function validSecret(supplied: string) {
  const expected = process.env.CRON_SECRET;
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
  setResponseHeader(event, 'cache-control', 'no-store');
  if (!['GET', 'POST'].includes(event.req.method)) {
    setResponseHeader(event, 'allow', 'GET, POST');
    throw createError({ statusCode: 405, statusMessage: 'method_not_allowed', data: { error: 'method_not_allowed' } });
  }
  const authorization = event.req.headers.get('authorization') ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!validSecret(token)) {
    throw createError({ statusCode: 401, statusMessage: 'unauthorized', data: { error: 'unauthorized' } });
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
      const { data: edition, error: editionError } = await db.from('editions').select('id,status')
        .eq('user_id', userId).eq('issue_date', date).maybeSingle();
      if (editionError) throw editionError;
      if (edition && ['published', 'partial'].includes(String(edition.status))) {
        return { started: false, already_published: true, issue_date: date };
      }
      const { data: activeRun, error } = await db.from('workflow_runs').select('status,started_at')
        .eq('user_id', userId).eq('issue_date', date).maybeSingle();
      if (error) throw error;
      const startedAt = activeRun?.started_at ? new Date(activeRun.started_at).getTime() : 0;
      const stillFresh = activeRun?.status === 'running' && Number.isFinite(startedAt)
        && Date.now() - startedAt < 15 * 60 * 1000;
      if (stillFresh) {
        setResponseStatus(event, 202);
        return { started: false, in_progress: true, issue_date: date };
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
    setResponseStatus(event, 202);
    return { started: true, issue_date: date, run_id: run.runId };
  } catch (error) {
    console.error('atrito.cron.start_failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    throw createError({ statusCode: 503, statusMessage: 'edition_generation_unavailable', data: { error: 'edition_generation_unavailable' } });
  }
});
