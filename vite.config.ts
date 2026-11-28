import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { workflow } from 'workflow/vite';

// Nitro supplies the Vercel server runtime that hosts Workflow SDK handlers.
// Keep its route scan in ./server so it does not overlap Vercel's root api/
// functions. Only these two explicitly public values are embedded in the browser.
export default defineConfig({
  plugins: [react(), nitro(), workflow()],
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
  },
});
