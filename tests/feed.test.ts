import { describe, expect, it } from 'vitest';
import { buildRssFeed } from '../server/feed';

describe('buildRssFeed', () => {
  it('escapes XML content and rejects unsafe article URLs', () => {
    const xml = buildRssFeed({
      issue_date: '2026-11-28',
      intro: 'Cultura & cidade <em>hoje</em>',
      edition_articles: [
        {
          translated_title: 'Títulos "sem" <script>',
          summary: 'Síntese & contexto',
          articles: {
            canonical_url: 'https://example.org/aspas',
            title: 'Títulos válidos',
          },
        },
        {
          translated_title: 'Leitura segura',
          summary: 'Uma descrição',
          articles: {
            canonical_url: 'https://example.org/texto?a=1&b=2',
            source_name: 'Jornal',
            published_at: '2026-11-27T14:00:00Z',
          },
        },
        {
          translated_title: 'Não deve entrar',
          articles: { canonical_url: 'javascript:alert(1)', title: 'Ignorado' },
        },
      ],
    }, 'https://atrito.example');

    expect(xml).toContain('Cultura &amp; cidade &lt;em&gt;hoje&lt;/em&gt;');
    expect(xml).toContain('Títulos &quot;sem&quot; &lt;script&gt;');
    expect(xml).toContain('https://example.org/texto?a=1&amp;b=2');
    expect(xml).not.toContain('javascript:');
    expect(xml).not.toContain('Ignorado');
  });

  it('never emits fields from personal agenda data', () => {
    const edition = {
      issue_date: '2026-11-28',
      intro: 'Edição pública',
      edition_articles: [],
      personal_events: [{ title: 'COMPROMISSO PRIVADO' }],
    } as Parameters<typeof buildRssFeed>[0] & { personal_events: Array<{ title: string }> };

    const xml = buildRssFeed(edition, 'https://atrito.example');
    expect(xml).not.toContain('COMPROMISSO PRIVADO');
  });

  it('requires a valid origin', () => {
    expect(() => buildRssFeed({ issue_date: '2026-11-28', intro: '' }, 'javascript:alert(1)')).toThrow();
  });
});
