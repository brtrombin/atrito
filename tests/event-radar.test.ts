import { describe, expect, it } from 'vitest';
import { parseCulturalEventSnapshot, parseEventRadar } from '../workflows/event-radar';

describe('parseEventRadar', () => {
  it('separates private appointments from cultural events and normalizes dates', () => {
    const markdown = `
### Já na agenda do Bruno
| Quando | Compromisso | Conflito |
| --- | --- | --- |
| Sáb 28/11, 19h | Compromisso particular | — |
| Dom 29/11, 11h | Outro compromisso | — |

### Feiras e grandes eventos
| Quando | Evento | Onde | Link | Confiança |
| --- | --- | --- | --- | --- |
| Seg 30/11 a sáb 5/12, 8h30–19h (abre 30/11 às 16h) | Feira de teste: artes e livros | Largo Central | [Brasil de Fato](https://example.org/feira) | Alta |
| Sáb 28 e dom 29/11 | Mostra de cinema grátis | Cinemateca | [Agenda](https://example.org/mostra) | Média (horário a confirmar) |
`;

    const result = parseEventRadar(markdown, '2026-11-28');
    expect(result?.personalEvents).toHaveLength(2);
    expect(result?.personalEvents[0]).toMatchObject({ event_date: '2026-11-28', starts_at: '2026-11-28T19:00:00-03:00' });
    expect(result?.culturalEvents).toHaveLength(2);
    expect(result?.culturalEvents[0]).toMatchObject({
      starts_on: '2026-11-30', ends_on: '2026-12-05', starts_at: '2026-11-30T16:00:00-03:00', confidence: 'high',
    });
    expect(result?.culturalEvents[1]).toMatchObject({ starts_on: '2026-11-28', ends_on: '2026-11-29', confidence: 'medium' });
    expect(JSON.stringify(result?.culturalEvents)).not.toContain('Compromisso particular');
  });

  it('returns null when no radar file is configured', () => {
    expect(parseEventRadar('', '2026-11-28')).toBeNull();
  });

  it('accepts only structured public cultural events from the separate snapshot', () => {
    const event = { title: 'Exposição', starts_on: '2026-12-01', ends_on: '2026-12-01', starts_at: null, venue: 'Museu', address: 'Rua', category: 'Exposição', price_text: 'Grátis', description: 'Abertura', url: 'https://example.org', source_name: 'Museu', confidence: 'high' };
    expect(parseCulturalEventSnapshot(JSON.stringify([event, { ...event, title: 'Unsafe', url: 'javascript:alert(1)' }]))).toEqual([event]);
    expect(parseCulturalEventSnapshot('not json')).toEqual([]);
  });
});
