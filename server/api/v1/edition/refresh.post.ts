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

  try {
    const date = issueDate();
    const token = `atrito:daily-edition:${data.user.id}:${date}`;
    try {
      const run = await start(dailyEditionWorkflow, [date], { experimental_hook: { token } });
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
