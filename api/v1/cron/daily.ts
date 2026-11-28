import { timingSafeEqual } from 'node:crypto';
import { start } from 'workflow/api';
import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';
import { dailyEditionWorkflow } from '../../../workflows/daily-edition.js';

function validSecret(req: ApiRequest) {
  const expected = process.env.CRON_SECRET;
  const header = req.headers.authorization ?? '';
  const supplied = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!expected || !supplied) return false;
  const a = Buffer.from(supplied); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function issueDate() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET, POST');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }
  if (!validSecret(req)) {
    res.statusCode = 401;
    return res.end(JSON.stringify({ error: 'unauthorized' }));
  }
  try {
    const date = issueDate();
    const run = await start(dailyEditionWorkflow, [date]);
    res.statusCode = 202;
    return res.end(JSON.stringify({ started: true, issue_date: date, run_id: run.runId }));
  } catch (error) {
    console.error('atrito.cron.start_failed', { name: error instanceof Error ? error.name : 'UnknownError' });
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: 'edition_generation_unavailable' }));
  }
}
