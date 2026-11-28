# Atrito

A personal editorial reading magazine for a daily, source-traceable edition.

## Target architecture

- React and Vite for the web app
- Vercel for hosting and scheduled orchestration
- Supabase PostgreSQL for durable application data
- Supabase Storage for private imports and exports
- Parallel as a supplementary discovery provider
- Provider adapters so search, extraction, and AI services can be replaced

## Migration principles

- The existing AppDeploy app remains the production version until the replacement has been validated.
- Do not commit credentials, personal agenda data, private preferences, or production exports to this public repository.
- Keep public cultural events separate from personal calendar data.
- Preserve source links and editorial provenance for published items.
- Make each daily workflow idempotent and recoverable by step.
- Use UTC for stored timestamps and `America/Sao_Paulo` for the editorial schedule.

## Status

Migration repository initialized. The current application and its data have not yet been migrated. Follow the architecture and migration plan before any production cutover.
