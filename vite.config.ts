import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';

// Nitro supplies the Vercel server runtime and registers Workflow's queue consumer.
// Keep its route scan in ./server so it does not overlap Vercel's root api/ functions.
export default defineConfig({
  plugins: [react(), nitro()],
  envPrefix: [],
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(process.env.VITE_SUPABASE_URL ?? ''),
    'import.meta.env.NEXT_PUBLIC_VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
      process.env.NEXT_PUBLIC_VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
    ),
  },
  nitro: {
    serverDir: './server',
    noExternals: true,
    modules: ['@workflow/nitro'],
  },
});
