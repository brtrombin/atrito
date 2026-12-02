type RadarEvent = Record<string, unknown>;
export type EventRadarCulturalEvent = {
  title: string; starts_on: string; ends_on: string; starts_at: string | null; venue: string; address: string;
  category: string; price_text: string; description: string; url: string; source_name: string;
  confidence: 'high' | 'medium' | 'unconfirmed';
};

function clean(value: string) {
  return value.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/[*_`]/g, '').trim();
}

function dateFor(day: number, month: number, issueDate: string) {
  const [year] = issueDate.split('-').map(Number);
  const issueMonth = Number(issueDate.slice(5, 7));
  const eventYear = month < issueMonth && issueMonth - month > 6 ? year + 1 : year;
  return `${eventYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function datesFrom(value: string, issueDate: string) {
  const matches = [...value.matchAll(/(\d{1,2})\/(\d{1,2})/g)];
  if (matches.length >= 2) {
    const start = dateFor(Number(matches[0][1]), Number(matches[0][2]), issueDate);
    const end = dateFor(Number(matches[1][1]), Number(matches[1][2]), issueDate);
    return { starts_on: start, ends_on: end };
  }
  if (matches.length === 1 && /\b(?:até|ate)\b/i.test(value)) {
    return { starts_on: issueDate, ends_on: dateFor(Number(matches[0][1]), Number(matches[0][2]), issueDate) };
  }
  if (matches.length === 1) {
    const single = value.match(new RegExp(`\\b(\\d{1,2})\\s*(?:e|,)\\s*(?:seg|ter|qua|qui|sex|sáb|sab|dom)?\\s*${matches[0][1]}\\/${matches[0][2]}\\b`, 'i'));
    if (single) return {
      starts_on: dateFor(Number(single[1]), Number(matches[0][2]), issueDate),
      ends_on: dateFor(Number(matches[0][1]), Number(matches[0][2]), issueDate),
    };
  }
  const range = value.match(/\b(\d{1,2})\s*(?:a|até|–|-)\s*(\d{1,2})\/(\d{1,2})\b/i);
  if (range) return {
    starts_on: dateFor(Number(range[1]), Number(range[3]), issueDate),
    ends_on: dateFor(Number(range[2]), Number(range[3]), issueDate),
  };
  if (matches.length === 1) {
    const date = dateFor(Number(matches[0][1]), Number(matches[0][2]), issueDate);
    return { starts_on: date, ends_on: date };
  }
  return null;
}

function startTime(value: string, date: string) {
  const opening = value.match(/abre\s+(?:\d{1,2}\/\d{1,2}\s+)?(?:às?\s*)?(\d{1,2})h(\d{2})?/i);
  const time = opening ?? value.match(/\b(\d{1,2})h(\d{2})?\b/i);
  if (!time) return null;
  return `${date}T${String(Number(time[1])).padStart(2, '0')}:${time[2] ?? '00'}:00-03:00`;
}

function rowsInSection(markdown: string, heading: string) {
  const start = markdown.indexOf(heading);
  if (start < 0) return [];
  const nextHeading = markdown.indexOf('\n### ', start + heading.length);
  const section = markdown.slice(start, nextHeading < 0 ? undefined : nextHeading);
  return section.split(/\r?\n/).filter(line => line.trim().startsWith('|'))
    .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()))
    .filter(cells => cells.length >= 2 && !cells.every(cell => /^[-:s]+$/.test(cell)));
}

function personalEvents(markdown: string, issueDate: string): RadarEvent[] {
  const rows = rowsInSection(markdown, '### Já na agenda do Bruno');
  return rows.slice(1).flatMap(cells => {
    const when = cells[0] ?? '';
    const title = clean(cells[1] ?? '');
    const date = datesFrom(when, issueDate);
    if (!date || !title) return [];
    return [{
      title, event_date: date.starts_on, starts_at: startTime(when, date.starts_on),
      ends_at: null, location: null, notes: cells[2] ? clean(cells[2]) : null, source: 'private_radar',
    }];
  });
}

function culturalEvents(markdown: string, issueDate: string): EventRadarCulturalEvent[] {
  const groups = [
    ['### Feiras e grandes eventos', 'Feiras e grandes eventos'],
    ['### Sessões e programação específica', 'Programação cultural'],
  ] as const;
  const output: EventRadarCulturalEvent[] = [];
  for (const [heading, category] of groups) {
    const rows = rowsInSection(markdown, heading);
    for (const cells of rows.slice(1)) {
      const when = cells[0] ?? '';
      const rawTitle = cells[1] ?? '';
      const venue = clean(cells[2] ?? '');
      const linkCell = cells.find(cell => /\]\(https?:\/\/[^)]+\)/i.test(cell)) ?? '';
      const url = rawTitle.match(/\]\((https?:\/\/[^)]+)\)/)?.[1]
        ?? linkCell.match(/\]\((https?:\/\/[^)]+)\)/)?.[1]
        ?? '';
      const title = clean(rawTitle);
      const dates = datesFrom(when, issueDate);
      if (!dates || !title || !venue || !url) continue;
      const confidenceText = cells[cells.length - 1] ?? '';
      const confidence = /\balta\b/i.test(confidenceText) ? 'high' : /\bmédia\b|\bmedia\b/i.test(confidenceText) ? 'medium' : 'unconfirmed';
      const detail = title.includes(':') ? title.slice(title.indexOf(':') + 1).trim() : title;
      const rationale = cells.length >= 6 ? clean(cells[3] ?? '') : '';
      output.push({
        title, ...dates, starts_at: startTime(when, dates.starts_on), venue,
        address: venue, category, price_text: /grátis|gratuit[oa]/i.test(when + ' ' + rawTitle) ? 'Gratuito' : 'Preço a confirmar',
        description: [detail, rationale, when].filter(Boolean).join(' · '), url,
        source_name: new URL(url).hostname.replace(/^www\./, ''), confidence,
      });
    }
  }
  return output;
}

export function parseEventRadar(markdown: string, issueDate: string): { personalEvents: RadarEvent[]; culturalEvents: EventRadarCulturalEvent[] } | null {
  if (!markdown.trim()) return null;
  return { personalEvents: personalEvents(markdown, issueDate), culturalEvents: culturalEvents(markdown, issueDate) };
}

export function parseCulturalEventSnapshot(value: string): EventRadarCulturalEvent[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((event): event is EventRadarCulturalEvent => {
      if (!event || typeof event !== 'object') return false;
      const row = event as Record<string, unknown>;
      return typeof row.title === 'string' && typeof row.starts_on === 'string'
        && typeof row.venue === 'string' && typeof row.description === 'string'
        && typeof row.url === 'string' && /^https?:\/\//i.test(row.url)
        && typeof row.source_name === 'string'
        && ['high', 'medium', 'unconfirmed'].includes(String(row.confidence));
    });
  } catch { return []; }
}
