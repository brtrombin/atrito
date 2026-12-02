import { timingSafeEqual } from 'node:crypto';
import { start } from 'workflow/api';
import { HookConflictError } from 'workflow/errors';
import { dailyEditionWorkflow } from '../../../workflows/daily-edition.js';
import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';
import { adminClient } from '../../../server/supabase.js';
import { deriveSupabasePassword } from '../../../server/shared-auth.js';

function issueDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function validCronSecret(req: ApiRequest) {
  const expected = process.env.CRON_SECRET ?? '';
  const authorization = req.headers.authorization;
  const supplied = typeof authorization === 'string' && authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET, POST');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }
  if (!validCronSecret(req)) {
    res.statusCode = 401;
    return res.end(JSON.stringify({ error: 'unauthorized' }));
  }

  try {
    const date = issueDate();
    const db = adminClient();
    const email = process.env.ATRI_TO_SHARED_LOGIN_EMAIL?.trim().toLowerCase();
    const sharedPassword = process.env.ATRI_TO_SHARED_LOGIN_PASSWORD ?? '';
    const serverKey = process.env.VITE_SUPABASE_SECRET_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || '';
    if (!email || !sharedPassword || !serverKey) throw new Error('Shared login account is not configured.');
    const { data: users, error: usersError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) throw usersError;
    let account = users.users.find(user => user.email?.toLowerCase() === email);
    if (!account) {
      const supabasePassword = deriveSupabasePassword(email, sharedPassword, serverKey);
      const { data, error } = await db.auth.admin.createUser({
        email, password: supabasePassword, email_confirm: true,
      });
      if (error) throw error;
      account = data.user;
    }
    const userId = account.id;
    const { error: profileError } = await db.from('profiles').upsert({
      id: userId, locale: 'pt-BR', timezone: 'America/Sao_Paulo',
    }, { onConflict: 'id' });
    if (profileError) throw profileError;

    const { data: edition, error: editionError } = await db.from('editions').select('id,status')
      .eq('user_id', userId).eq('issue_date', date).maybeSingle();
    if (editionError) throw editionError;
    if (edition && ['published', 'partial'].includes(String(edition.status))) {
      return res.end(JSON.stringify({ started: false, already_published: true, issue_date: date }));
    }

    const { data: activeRun, error: runError } = await db.from('workflow_runs').select('status,started_at')
      .eq('user_id', userId).eq('issue_date', date).maybeSingle();
    if (runError) throw runError;
    const startedAt = activeRun?.started_at ? Date.parse(activeRun.started_at) : 0;
    const fresh = activeRun?.status === 'running' && Number.isFinite(startedAt) && Date.now() - startedAt < 15 * 60 * 1000;
    if (fresh) {
      res.statusCode = 202;
      return res.end(JSON.stringify({ started: false, in_progress: true, issue_date: date }));
    }
    if (activeRun?.status === 'running') {
      const { error } = await db.from('workflow_runs').update({
        status: 'failed', current_step: 'failed', finished_at: new Date().toISOString(),
        error_summary: 'Run expired without reporting a final status.',
      }).eq('user_id', userId).eq('issue_date', date).eq('status', 'running');
      if (error) throw error;
    }

    try {
      const run = await start(dailyEditionWorkflow, [date], {
        experimental_hook: { token: `atrito:cron:${userId}:${date}` },
      });
      res.statusCode = 202;
      return res.end(JSON.stringify({ started: true, issue_date: date, run_id: run.runId }));
    } catch (error) {
      if (HookConflictError.is(error)) {
        res.statusCode = 202;
        return res.end(JSON.stringify({ started: false, in_progress: true, issue_date: date }));
      }
      throw error;
    }
  } catch (error) {
    console.error('atrito.cron.start_failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message.slice(0, 240) : 'Unknown failure',
    });
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: 'edition_generation_unavailable' }));
  }
}
