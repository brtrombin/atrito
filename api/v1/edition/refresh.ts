import { start } from 'workflow/api';
import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';
import { authenticatedUser } from '../../../server/auth.js';
import { adminClient } from '../../../server/supabase.js';
import { dailyEditionWorkflow } from '../../../workflows/daily-edition.js';

function issueDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'POST');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }
  const user = await authenticatedUser(req, res);
  if (!user) return;

  const date = issueDate();
  try {
    const { data: activeRun, error: runError } = await adminClient().from('workflow_runs')
      .select('status,started_at')
      .eq('user_id', user.id)
      .eq('issue_date', date)
      .maybeSingle();
    if (runError) throw runError;

    const startedAt = activeRun?.started_at ? new Date(activeRun.started_at).getTime() : 0;
    const stillFresh = activeRun?.status === 'running' && Number.isFinite(startedAt)
      && Date.now() - startedAt < 60 * 60 * 1000;
    if (stillFresh) {
      res.statusCode = 409;
      return res.end(JSON.stringify({ error: 'edition_refresh_in_progress', issue_date: date }));
    }

    const run = await start(dailyEditionWorkflow, [date]);
    res.statusCode = 202;
    return res.end(JSON.stringify({ started: true, issue_date: date, run_id: run.runId }));
  } catch (error) {
    console.error('atrito.edition.refresh_failed', { name: error instanceof Error ? error.name : 'UnknownError' });
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: 'edition_generation_unavailable' }));
  }
}
