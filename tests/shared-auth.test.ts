import { describe, expect, it } from 'vitest';
import { deriveSupabasePassword } from '../server/shared-auth.js';

describe('deriveSupabasePassword', () => {
  it('returns a stable Supabase credential longer than the minimum', () => {
    const first = deriveSupabasePassword('reader@example.com', 'senha-curta', 'server-only-key');
    const second = deriveSupabasePassword('reader@example.com', 'senha-curta', 'server-only-key');
    expect(first).toBe(second);
    expect(first.length).toBeGreaterThanOrEqual(6);
    expect(first).not.toBe('senha-curta');
  });

  it('changes when the account, shared password, or server key changes', () => {
    const base = deriveSupabasePassword('reader@example.com', 'senha-curta', 'server-only-key');
    expect(deriveSupabasePassword('other@example.com', 'senha-curta', 'server-only-key')).not.toBe(base);
    expect(deriveSupabasePassword('reader@example.com', 'other', 'server-only-key')).not.toBe(base);
    expect(deriveSupabasePassword('reader@example.com', 'senha-curta', 'another-server-key')).not.toBe(base);
  });
});
