import { readFile } from 'node:fs/promises';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { workflow } from 'workflow/vite';

function radarCalendarAsset(): Plugin {
  return {
    name: 'atrito-radar-calendar',
    apply: 'build',
    async generateBundle() {
      const source = await readFile(new URL('./radar-poa.ics', import.meta.url), 'utf8');
      this.emitFile({ type: 'asset', fileName: 'radar-poa.ics', source });
    },
  };
}

// Nitro supplies the Vercel server runtime and registers Workflow's queue consumer.
// Keep its route scan in ./server so it does not overlap Vercel's root api/ functions.
export default defineConfig({
  plugins: [react(), nitro(), workflow({ dirs: ['./workflows'] }), radarCalendarAsset()],
  envPrefix: [],
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(process.env.VITE_SUPABASE_URL ?? ''),
    'import.meta.env.NEXT_PUBLIC_VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
      process.env.NEXT_PUBLIC_VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
    ),
  },
  nitro: {
    serverDir: './server',
    modules: ['@workflow/nitro'],
  },
});
