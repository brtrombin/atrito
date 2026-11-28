import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { workflow } from 'workflow/vite';

// Nitro supplies the Vercel server runtime that hosts Workflow SDK handlers.
// Only these two explicitly public values are embedded in the browser bundle.
// In particular, do not use the generic VITE_ prefix: the Supabase integration
// also creates server credentials whose generated names currently start VITE_.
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
    serverDir: './',
    noExternals: true,
  },
});
