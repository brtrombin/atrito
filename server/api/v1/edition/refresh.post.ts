import { timingSafeEqual } from 'node:crypto';
import { createError, defineEventHandler, setResponseHeader } from 'nitro/h3';
import { start } from 'workflow/api';
import { HookConflictError } from 'workflow/errors';
import { dailyEditionWorkflow } from '../../../../workflows/daily-edition.js';
import { adminClient } from '../../../supabase.js';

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
  const authorization = event.req.headers.get('authorization') ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) {
    throw createError({ statusCode: 401, statusMessage: 'unauthorized', data: { error: 'unauthorized' } });
  }

  const { data, error: authError } = await adminClient().auth.getUser(token);
  if (authError || !data.user) {
    throw createError({ statusCode: 401, statusMessage: 'unauthorized', data: { error: 'unauthorized' } });
  }

  const expectedPassword = process.env.ATRI_TO_SHARED_LOGIN_PASSWORD ?? '';
  let suppliedPassword = '';
  try {
    const body = await event.req.json() as { password?: unknown };
    if (typeof body.password === 'string') suppliedPassword = body.password;
  } catch { /* Invalid or empty JSON is handled as an incorrect password. */ }
  const expected = Buffer.from(expectedPassword);
  const supplied = Buffer.from(suppliedPassword);
  const passwordMatches = expected.length > 0 && expected.length === supplied.length && timingSafeEqual(expected, supplied);
  if (!passwordMatches) {
    throw createError({ statusCode: 401, statusMessage: 'refresh_password_required', data: { error: 'refresh_password_required' } });
  }

  try {
    const date = issueDate();
    const db = adminClient();
    const { data: current, error: currentError } = await db.from('workflow_runs')
      .select('status,started_at')
      .eq('user_id', data.user.id)
      .eq('issue_date', date)
      .maybeSingle();
    if (currentError) throw currentError;
    const startedAt = current?.started_at ? Date.parse(current.started_at) : 0;
    const isFreshRun = current?.status === 'running' && Number.isFinite(startedAt) && Date.now() - startedAt < 15 * 60 * 1000;
    if (isFreshRun) return { started: false, already_running: true, issue_date: date };
    if (current?.status === 'running') {
      const { error: expireError } = await db.from('workflow_runs').update({
        status: 'failed', current_step: 'failed', finished_at: new Date().toISOString(),
        error_summary: 'Run expired without reporting a final status.',
      }).eq('user_id', data.user.id).eq('issue_date', date).eq('status', 'running');
      if (expireError) throw expireError;
    }

    const runToken = `atrito:daily-edition:${data.user.id}:${date}:${Date.now()}:${crypto.randomUUID()}`;
    try {
      const run = await start(dailyEditionWorkflow, [date], { experimental_hook: { token: runToken } });
      return { started: true, issue_date: date, run_id: run.runId };
    } catch (error) {
      if (!HookConflictError.is(error)) throw error;
      return { started: false, already_running: true, issue_date: date, run_id: error.conflictingRunId };
    }
  } catch (error) {
    console.error('atrito.edition.refresh_failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message.slice(0, 240) : 'Unknown failure',
    });
    throw createError({
      statusCode: 503,
      statusMessage: 'edition_generation_unavailable',
      data: { error: 'edition_generation_unavailable' },
    });
  }
});
