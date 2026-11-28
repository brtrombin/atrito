import { FatalError, sleep } from 'workflow';
import { adminClient } from '../server/supabase.js';

type Context = {
  userId: string;
  workflowRunId: string;
  issueDate: string;
  preferences: unknown;
  personalEvents: Array<Record<string, unknown>>;
  excludedUrls: Set<string>;
  recoverableArticles: Item[];
};

type Item = {
  title: string; translated_title: string; original_title: string; original_language: string;
  url: string; source_name: string; published_at: string; region: 'rs'|'brazil'|'latin_america'|'world'|'essay';
  section: 'news'|'essay'; summary: string; editorial_body: string; reading_minutes: number;
  image_url: string; image_alt: string; supporting_urls: string[];
};

type EditionResearch = {
  intro: string;
  articles: Item[];
  events: Array<{
    title: string; starts_on: string; ends_on: string; starts_at: string; venue: string;
    address: string; category: string; price_text: string; description: string;
    url: string; source_name: string; confidence: 'high'|'medium'|'unconfirmed';
  }>;
};

const articleSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    title: { type: 'string' }, translated_title: { type: 'string' }, original_title: { type: 'string' },
    original_language: { type: 'string' }, url: { type: 'string' }, source_name: { type: 'string' },
    published_at: { type: 'string' }, region: { type: 'string', enum: ['rs','brazil','latin_america','world','essay'] },
    section: { type: 'string', enum: ['news','essay'] }, summary: { type: 'string' },
    editorial_body: { type: 'string', description: 'News: 650–800 words; essays: 800–1,000 words, in original Portuguese prose based on verified sources and never copied from a source. Begin with the concrete event or argument, not the headline or deck. Develop detail, context, evidence, lived effects, and the stakes in distinct paragraphs. Avoid formulaic caveats and generic endings. Use uncertainty only when material. Separate paragraphs with blank lines.' },
    reading_minutes: { type: 'integer' }, image_url: { type: 'string' },
    image_alt: { type: 'string' }, supporting_urls: { type: 'array', items: { type: 'string' } },
  },
  required: ['title','translated_title','original_title','original_language','url','source_name','published_at','region','section','summary','editorial_body','reading_minutes','image_url','image_alt','supporting_urls'],
} as const;

const eventSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    title: { type: 'string' }, starts_on: { type: 'string' }, ends_on: { type: 'string' },
    starts_at: { type: 'string' }, venue: { type: 'string' }, address: { type: 'string' },
    category: { type: 'string' }, price_text: { type: 'string' }, description: { type: 'string' },
    url: { type: 'string' }, source_name: { type: 'string' },
    confidence: { type: 'string', enum: ['high','medium','unconfirmed'] },
  },
  required: ['title','starts_on','ends_on','starts_at','venue','address','category','price_text','description','url','source_name','confidence'],
} as const;

function todayInSaoPaulo() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function parsePersonalRadar(markdown: string, issueDate: string) {
  const start = markdown.indexOf('### Já na agenda do Bruno');
  if (start < 0) return [];
  const end = markdown.indexOf('### ', start + 4);
  const section = markdown.slice(start, end < 0 ? undefined : end);
  const issue = new Date(issueDate + 'T12:00:00-03:00');
  const year = issue.getUTCFullYear();
  const events = [];
  const rowPattern = /^\|\s*[^|]*?\b(\d{1,2})\/(\d{1,2})(?:,\s*(\d{1,2})h)?\s*\|\s*([^|]+)\|/gm;
  for (const match of section.matchAll(rowPattern)) {
    const day = Number(match[1]); const month = Number(match[2]); const hour = match[3] ? Number(match[3]) : null;
    const title = match[4].split('|')[0].trim();
    let eventYear = year;
    if (month < issue.getMonth() + 1) eventYear++;
    const eventDate = `${eventYear}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    if (!title || eventDate < issueDate) continue;
    const startsAt = hour === null ? null : `${eventDate}T${String(hour).padStart(2,'0')}:00:00-03:00`;
    events.push({ title, event_date: eventDate, starts_at: startsAt, ends_at: null, location: null, notes: null });
  }
  return events;
}

async function loadContext(issueDate: string): Promise<Context> {
  'use step';
  console.info('atrito.daily.load_context', { issueDate });
  const email = process.env.ATRI_TO_SHARED_LOGIN_EMAIL?.trim().toLowerCase();
  if (!email) throw new FatalError('Shared login email is not configured.');
  const db = adminClient();
  const { data: page, error: userError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (userError) throw userError;
  const user = page.users.find(candidate => candidate.email?.toLowerCase() === email);
  if (!user) throw new FatalError('Shared-login account is not initialized.');

  const { error: profileError } = await db.from('profiles').upsert({ id: user.id, locale: 'pt-BR', timezone: 'America/Sao_Paulo' }, { onConflict: 'id' });
  if (profileError) throw profileError;
  const { data: prefs, error: prefError } = await db.from('preference_versions').select('config_json')
    .eq('profile_id', user.id).order('version', { ascending: false }).limit(1);
  if (prefError) throw prefError;
  const privateProfile = process.env.ATRI_TO_EDITORIAL_PROFILE ?? '';
  if (!prefs?.length && privateProfile) {
    const { error } = await db.from('preference_versions').insert({ profile_id: user.id, version: 1, config_json: { editorial_profile: privateProfile } });
    if (error) throw error;
  }
  const preferences = prefs?.[0]?.config_json ?? { editorial_profile: privateProfile };

  const { data: workflowRun, error: runError } = await db.from('workflow_runs').upsert({
    user_id: user.id, issue_date: issueDate, status: 'running', current_step: 'research',
    idempotency_key: `daily:${user.id}:${issueDate}`, started_at: new Date().toISOString(),
  }, { onConflict: 'user_id,issue_date' }).select('id').single();
  if (runError) throw runError;

  const historyCutoff = new Date(Date.now() - 120 * 86400000).toISOString();
  const issueStart = new Date(`${issueDate}T00:00:00-03:00`).toISOString();
  const nextIssueStart = new Date(new Date(`${issueDate}T00:00:00-03:00`).getTime() + 86400000).toISOString();
  const { data: history, error: historyError } = await db.from('articles')
    .select('canonical_url,title,source_name,published_at,raw_excerpt,region,kind,metadata,first_seen_at')
    .gte('first_seen_at', historyCutoff).limit(1500);
  if (historyError) throw historyError;
  const excludedUrls = new Set((history ?? [])
    .filter(row => row.first_seen_at < issueStart)
    .map(row => row.canonical_url));
  const { data: currentEdition, error: currentEditionError } = await db.from('editions')
    .select('id').eq('user_id', user.id).eq('issue_date', issueDate).maybeSingle();
  if (currentEditionError) throw currentEditionError;
  const currentLinks = currentEdition?.id
    ? await db.from('edition_articles').select('articles(canonical_url)').eq('edition_id', currentEdition.id)
    : { data: [], error: null };
  if (currentLinks.error) throw currentLinks.error;
  const currentlyPublishedUrls = new Set((currentLinks.data ?? []).flatMap((link: Record<string, unknown>) => {
    const article = link.articles as Record<string, unknown> | null;
    const url = typeof article?.canonical_url === 'string' ? canonicalUrl(article.canonical_url) : null;
    return url ? [url] : [];
  }));
  const validRegions = new Set(['rs','brazil','latin_america','world','essay']);
  const recoverableArticles: Item[] = (history ?? []).flatMap(row => {
    if (row.first_seen_at < issueStart || row.first_seen_at >= nextIssueStart) return [];
    const metadata = (row.metadata ?? {}) as Record<string, unknown>;
    const body = typeof metadata.editorial_body === 'string' ? metadata.editorial_body : '';
    const url = canonicalUrl(row.canonical_url);
    const region = String(row.region ?? '');
    if (!url || !validRegions.has(region) || currentlyPublishedUrls.has(url)) return [];
    const section = row.kind === 'essay' ? 'essay' : 'news';
    const title = String(row.title ?? '');
    const words = body.trim().split(/\s+/).filter(Boolean).length;
    if (words < (section === 'essay' ? 750 : 600)) return [];
    const supporting = Array.isArray(metadata.supporting_urls) ? metadata.supporting_urls.filter((value): value is string => typeof value === 'string') : [];
    return [{
      title, translated_title: title, original_title: typeof metadata.original_title === 'string' ? metadata.original_title : '',
      original_language: typeof metadata.original_language === 'string' ? metadata.original_language : 'pt',
      url, source_name: String(row.source_name ?? new URL(url).hostname),
      published_at: String(row.published_at ?? issueDate), region: region as Item['region'], section,
      summary: String(row.raw_excerpt ?? ''), editorial_body: body, reading_minutes: Math.max(1, Math.ceil(words / 220)),
      image_url: typeof metadata.hero_image_url === 'string' ? metadata.hero_image_url : '',
      image_alt: typeof metadata.image_alt === 'string' ? metadata.image_alt : '', supporting_urls: supporting,
    }];
  });
  const { data: personal, error: personalError } = await db.from('personal_events')
    .select('title,starts_at,ends_at,event_date,location,notes').eq('user_id', user.id)
    .gte('event_date', issueDate).lte('event_date', new Date(new Date(issueDate + 'T12:00:00-03:00').getTime() + 7 * 86400000).toISOString().slice(0,10))
    .order('event_date').limit(100);
  if (personalError) throw personalError;
  const radarEvents = parsePersonalRadar(process.env.ATRI_TO_EVENT_RADAR_MD ?? '', issueDate);
  const personalEvents = [...(personal ?? [])];
  for (const event of radarEvents) {
    if (!personalEvents.some(row => row.event_date === event.event_date && row.title === event.title)) personalEvents.push(event);
  }
  await db.from('workflow_steps').upsert({ run_id: workflowRun.id, step_name: 'load_context', status: 'succeeded', attempt: 1, finished_at: new Date().toISOString() }, { onConflict: 'run_id,step_name' });
  return { userId: user.id, workflowRunId: workflowRun.id, issueDate, preferences, personalEvents, excludedUrls, recoverableArticles };
}

async function createResearchTask(issueDate: string, editorialProfile: string): Promise<string> {
  'use step';
  // This request deliberately contains no personal calendar, event-radar, rating, history, or profile data.
  const apiKey = process.env.PARALLEL_API_KEY;
  if (!apiKey) throw new FatalError('Parallel API is not configured.');
  const profile = editorialProfile.trim().slice(0, 8000);
  const prompt = [
    `Prepare a current daily magazine issue for ${issueDate} (America/Sao_Paulo), based only on public web sources.`,
    'Return two strong, current news stories about Rio Grande do Sul; two about Brazil; two about Latin America; two about the rest of the world; and at least three substantial essays. Add up to six essays only when each is genuinely new, intellectually substantial, and strong for this reader; never pad. At least three of the eight news stories should cover culture, books, exhibitions, festivals, music, film, public ideas or cultural life, spread across regions when strong current reporting exists. Prioritize the reader’s cultural interests alongside labor, politics, rights, science and economics. Avoid routine crime briefs, minor incidents and low-impact government announcements. Use a government release only for a major policy or verified public emergency, preferably corroborated by independent reporting. Prefer news published in the last 72 hours; older items require a genuinely new development. Never duplicate the same event. Reject a candidate if it is merely a routine bulletin, ceremony preview without new reporting, or a minor administrative announcement; replace it with a stronger cultural, social or political story. Prefer essays published within 72 hours, otherwise within 42 days.',
    'EDITORIAL PROFILE FROM THE READER: ' + (profile || 'No profile text is available. Use the stated editorial direction below.'),
    'Use the profile to guide topic selection, not to repeat personal information. Strongly prioritize the radical left, socialist, labor, feminist, anti-racist, decolonial, environmental justice, cultural and progressive perspectives. Prefer independent, public, cooperative, union, movement-based, and clearly progressive publishers. Do not choose essays from conservative or centrist magazines and think tanks when a strong progressive source exists. Use mainstream or centrist outlets mainly to verify facts when needed. Do not treat any source as an unquestionable authority; corroborate consequential claims.',
    'Build an intentionally balanced issue, not a feed of whatever is easiest to find. Culture, books, exhibitions, music, festivals, film, visual arts, ideas and public life deserve space alongside politics, labor, rights, science and economics. Prefer pieces with a clear cultural or social question, original reporting, strong evidence, or a consequential local impact. Avoid crime briefs, routine official announcements, low-impact incidents, celebrity filler and generic economic updates. Rank candidate stories by significance, fit with the reader’s profile, freshness, cultural interest and source quality before selecting them. For essays, select sources with an explicit progressive, socialist, labor, feminist, anti-racist, decolonial or environmental-justice orientation whenever a credible fit exists; reject conservative or centrist essay outlets rather than treating their inclusion as ideological balance.',
    'Verify publication dates, event dates, direct publisher URLs, names, figures and the status of events or decisions. Do not duplicate stories. If the source date is unclear, say so rather than presenting the item as fresh.',
    'For each story, write a separate 35–50 word Portuguese deck that tells the reader what happened and why it matters without repeating the headline. Then write substantial original Portuguese coverage: 650–800 words for news and 800–1,000 words for essays. Build it from verified reporting and linked evidence, never copying a source or pretending to have accessed text you could not verify. Give the reader concrete details, context, people affected, conflicting interpretations and stakes in varied paragraphs. Write with the cadence of reported magazine prose, not a research memo. Keep caveats only when they change the reader’s understanding; do not repeatedly narrate what the reporting could not verify. Avoid stock openings, paired “on the one hand” paragraphs and formulaic endings. The deck and body must contribute different information. Translate title and body into Brazilian Portuguese while retaining the original title and language. Add one or two supporting URLs. Do not invent image URLs; leave them empty unless verified.',
    'Write a 50–65 word opening in natural Brazilian Portuguese, as a magazine editor addressing one reader. Use two concrete details from two selected stories and make their relation clear in ordinary language. Let the lead fact carry the paragraph; do not summarize every section. Do not use stock phrases, announce the contents, name article counts or regions, list subjects, mention the agenda, or end with a moral. Avoid “Nesta edição”, “O dia pede”, “divide espaço com”, “a cobertura acompanha” and “a agenda reúne”. No Markdown or links.',
    'Also find up to seven verified cultural events in Porto Alegre or Rio Grande do Sul within the next seven days. Prioritize exhibitions, openings, fairs, festivals, screenings, live music and public cultural programs. Include date, venue, price, official or credible source URL, and confidence. Leave personal calendar fields out.',
  ].join('\n\n');
  const output_schema = {
    type: 'json', json_schema: {
      type: 'object', additionalProperties: false,
      properties: {
        intro: { type: 'string' },
        articles: { type: 'array', items: articleSchema },
        events: { type: 'array', items: eventSchema },
      },
      required: ['intro','articles','events'],
    },
  };
  const response = await fetch('https://api.parallel.ai/v1/tasks/runs', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': apiKey },
    body: JSON.stringify({ input: prompt, processor: 'pro', task_spec: { output_schema } }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Parallel task creation failed with ${response.status}`);
  const payload = await response.json() as { run_id?: string };
  if (!payload.run_id) throw new Error('Parallel task did not return a run ID.');
  return payload.run_id;
}

async function readTaskStatus(runId: string): Promise<{ status: string; error?: { message?: string } }> {
  'use step';
  const response = await fetch(`https://api.parallel.ai/v1/tasks/runs/${encodeURIComponent(runId)}`, {
    headers: { 'x-api-key': process.env.PARALLEL_API_KEY ?? '' }, signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`Parallel status check failed with ${response.status}`);
  return response.json() as Promise<{ status: string; error?: { message?: string } }>;
}

async function readTaskResult(runId: string): Promise<{ output?: { content?: EditionResearch; basis?: unknown[] } }> {
  'use step';
  const response = await fetch(`https://api.parallel.ai/v1/tasks/runs/${encodeURIComponent(runId)}/result`, {
    headers: { 'x-api-key': process.env.PARALLEL_API_KEY ?? '' }, signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Parallel result fetch failed with ${response.status}`);
  return response.json() as Promise<{ output?: { content?: EditionResearch; basis?: unknown[] } }>;
}

function canonicalUrl(value: string) {
  try {
    const url = new URL(value);
    if (!['http:','https:'].includes(url.protocol)) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(key)) url.searchParams.delete(key);
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/$/, '');
    return url.toString();
  } catch { return null; }
}

function normalizeDate(value: unknown): string | null {
  const match = String(value ?? '').match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (!match) return null;
  const date = new Date(`${match[1]}T12:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== match[1] ? null : match[1];
}

function normalizeTimestamp(value: unknown, dateFallback: string): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const timeOnly = raw.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
  let candidate: string;
  if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(raw) && timeOnly) {
    candidate = `${dateFallback}T${String(timeOnly[1]).padStart(2, '0')}:${timeOnly[2]}:${timeOnly[3] ?? '00'}-03:00`;
  } else {
    const match = raw.match(/(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}:\d{2})?)?/);
    if (!match) return null;
    candidate = match[2]
      ? `${match[1]}T${match[2]}:${match[3] ?? '00'}${match[4] ?? '-03:00'}`
      : `${match[1]}T12:00:00-03:00`;
  }
  const timestamp = new Date(candidate);
  return Number.isNaN(timestamp.getTime()) ? null : timestamp.toISOString();
}

function normalizeDeck(title: string, value: string) {
  const deck = String(value ?? '').trim();
  const headline = String(title ?? '').trim();
  if (!headline || !deck.toLocaleLowerCase('pt-BR').startsWith(headline.toLocaleLowerCase('pt-BR'))) return deck;
  return deck.slice(headline.length).replace(/^\s*[:—–-]?\s*/, '').trim();
}

async function publishEdition(context: Context, result: { output?: { content?: EditionResearch; basis?: unknown[] } }) {
  'use step';
  const research = result.output?.content;
  if (!research || !Array.isArray(research.articles)) throw new FatalError('Research output did not match the required edition format.');
  const db = adminClient();
  const uniqueArticles = new Map<string, Item>();
  for (const item of [...research.articles, ...context.recoverableArticles]) {
    const url = canonicalUrl(item.url);
    const bodyWords = (item.editorial_body ?? '').trim().split(/\s+/).filter(Boolean).length;
    const minimumWords = item.section === 'essay' ? 750 : 600;
    if (!url || bodyWords < minimumWords || context.excludedUrls.has(url)) continue;
    if (!uniqueArticles.has(url)) uniqueArticles.set(url, item);
  }
  const unseen = [...uniqueArticles.values()];
  const selected = [
    ...unseen.filter(item => item.section === 'news' && item.region === 'rs').slice(0,2),
    ...unseen.filter(item => item.section === 'news' && item.region === 'brazil').slice(0,2),
    ...unseen.filter(item => item.section === 'news' && item.region === 'latin_america').slice(0,2),
    ...unseen.filter(item => item.section === 'news' && item.region === 'world').slice(0,2),
    ...unseen.filter(item => item.section === 'essay').slice(0,6),
  ];
  const counts = {
    rs: selected.filter(item => item.section === 'news' && item.region === 'rs').length,
    brazil: selected.filter(item => item.section === 'news' && item.region === 'brazil').length,
    latin_america: selected.filter(item => item.section === 'news' && item.region === 'latin_america').length,
    world: selected.filter(item => item.section === 'news' && item.region === 'world').length,
    essays: selected.filter(item => item.section === 'essay').length,
  };
  const complete = counts.rs >= 2 && counts.brazil >= 2 && counts.latin_america >= 2 && counts.world >= 2 && counts.essays >= 3;
  const { data: existing, error: findError } = await db.from('editions').select('id').eq('user_id', context.userId).eq('issue_date', context.issueDate).maybeSingle();
  if (findError) throw findError;
  let editionId = existing?.id as string | undefined;
  if (editionId) {
    for (const table of ['edition_articles','edition_events','edition_personal_events']) {
      const { error } = await db.from(table).delete().eq('edition_id', editionId);
      if (error) throw error;
    }
  } else {
    const { data, error } = await db.from('editions').insert({ user_id: context.userId, issue_date: context.issueDate, status: 'draft', intro: '', region_intros: {} }).select('id').single();
    if (error) throw error;
    editionId = data.id;
  }

  const articleRows = [];
  for (const [index, item] of selected.entries()) {
    const url = canonicalUrl(item.url)!;
    const { data, error } = await db.from('articles').upsert({
      canonical_url: url, title: item.title || item.translated_title, source_name: item.source_name || new URL(url).hostname,
      published_at: normalizeTimestamp(item.published_at, context.issueDate), raw_excerpt: normalizeDeck(item.translated_title || item.title, item.summary), region: item.region,
      kind: item.section === 'essay' ? 'essay' : 'news',
      metadata: {
        editorial_body: item.editorial_body, hero_image_url: canonicalUrl(item.image_url) || '',
        image_alt: item.image_alt || '', original_language: item.original_language || '',
        supporting_urls: (item.supporting_urls || []).map(canonicalUrl).filter(Boolean),
        research_basis: result.output?.basis || [],
      },
    }, { onConflict: 'canonical_url' }).select('id').single();
    if (error) throw error;
    articleRows.push({ edition_id: editionId, article_id: data.id, section: item.section, position: index + 1, summary: normalizeDeck(item.translated_title || item.title, item.summary), translated_title: item.translated_title || item.title, original_title: item.original_title || '', reading_minutes: Math.max(1, Math.ceil(item.editorial_body.trim().split(/\s+/).filter(Boolean).length / 220)) });
  }
  if (articleRows.length) {
    const { error } = await db.from('edition_articles').insert(articleRows);
    if (error) throw error;
  }

  const maximumDate = new Date(new Date(context.issueDate + 'T12:00:00-03:00').getTime() + 7 * 86400000).toISOString().slice(0,10);
  let eventPosition = 0;
  for (const event of (research.events || [])) {
    const startsOn = normalizeDate(event.starts_on);
    if (!startsOn || startsOn < context.issueDate || startsOn > maximumDate) continue;
    const startsAt = normalizeTimestamp(event.starts_at, startsOn);
    const endsOn = normalizeDate(event.ends_on);
    const url = canonicalUrl(event.url);
    if (!url || !event.title || !event.venue) continue;
    let eventId: string;
    const { data: match, error: lookupError } = await db.from('cultural_events').select('id').eq('url', url).eq('starts_on', startsOn).limit(1).maybeSingle();
    if (lookupError) throw lookupError;
    if (match?.id) {
      eventId = match.id;
      const { error } = await db.from('cultural_events').update({ ...event, starts_on: startsOn, ends_on: endsOn, starts_at: startsAt, source_name: event.source_name || new URL(url).hostname, url, verified_at: new Date().toISOString(), status: 'scheduled' }).eq('id', eventId);
      if (error) throw error;
    } else {
      const { data, error } = await db.from('cultural_events').insert({ ...event, starts_on: startsOn, ends_on: endsOn, starts_at: startsAt, source_name: event.source_name || new URL(url).hostname, url, verified_at: new Date().toISOString(), status: 'scheduled' }).select('id').single();
      if (error) throw error;
      eventId = data.id;
    }
    const { error } = await db.from('edition_events').upsert({ edition_id: editionId, event_id: eventId, position: ++eventPosition }, { onConflict: 'edition_id,event_id' });
    if (error) throw error;
  }

  let personalPosition = 0;
  for (const event of context.personalEvents.filter(row => String(row.event_date) >= context.issueDate && String(row.event_date) <= maximumDate).slice(0,20)) {
    const { data: existingEvent, error: findEventError } = await db.from('personal_events').select('id')
      .eq('user_id', context.userId).eq('event_date', event.event_date).eq('title', event.title).limit(1).maybeSingle();
    if (findEventError) throw findEventError;
    let eventId: string;
    if (existingEvent?.id) eventId = existingEvent.id;
    else {
      const { data, error } = await db.from('personal_events').insert({ ...event, user_id: context.userId, source: 'private_radar', synced_at: new Date().toISOString() }).select('id').single();
      if (error) throw error;
      eventId = data.id;
    }
    const { error } = await db.from('edition_personal_events').upsert({ edition_id: editionId, personal_event_id: eventId, position: ++personalPosition }, { onConflict: 'edition_id,personal_event_id' });
    if (error) throw error;
  }

  const { error: editionError } = await db.from('editions').update({
    status: complete ? 'published' : 'partial', intro: research.intro || '',
    region_intros: counts, published_at: new Date().toISOString(),
    errors: complete ? [] : [{ reason: 'editorial_minimum_not_met', counts }],
  }).eq('id', editionId);
  if (editionError) throw editionError;
  const { error: runError } = await db.from('workflow_runs').update({
    status: complete ? 'succeeded' : 'partial', current_step: 'published',
    finished_at: new Date().toISOString(), error_summary: complete ? null : 'Editorial minimum not met.',
  }).eq('id', context.workflowRunId);
  if (runError) throw runError;
  console.info('atrito.daily.published', { issueDate: context.issueDate, counts, status: complete ? 'published' : 'partial' });
  return { issueDate: context.issueDate, counts, status: complete ? 'published' : 'partial' };
}

export async function dailyEditionWorkflow(issueDate: string) {
  'use workflow';
  const context = await loadContext(issueDate);
  const profile = context.preferences && typeof context.preferences === 'object' ? (context.preferences as Record<string, unknown>).editorial_profile : '';
  const taskId = await createResearchTask(issueDate, typeof profile === 'string' ? profile : '');
  for (let attempt = 0; attempt < 120; attempt++) {
    await sleep('30s');
    const status = await readTaskStatus(taskId);
    if (status.status === 'failed' || status.status === 'cancelled') {
      throw new FatalError(`Parallel task ${status.status}: ${status.error?.message || 'no detail'}`);
    }
    if (status.status === 'completed') {
      const result = await readTaskResult(taskId);
      return await publishEdition(context, result);
    }
  }
  throw new FatalError('Parallel research exceeded the one-hour editorial window.');
}
