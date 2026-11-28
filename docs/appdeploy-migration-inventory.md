# AppDeploy migration inventory (historical)

> This document records the original migration plan and legacy runtime. It is not the current deployment guide. Atrito now runs on Vercel and Supabase; see the repository [README](../README.md) for current routes, secrets, cron schedule, and operations.

This note records the legacy runtime contract for migration. It contains no private preference values, agenda entries, credentials, or imported production data.

## Legacy dependencies found

- Frontend: React + Vite; imports `@appdeploy/client` for auth and API calls.
- Backend: imports `@appdeploy/sdk` for routing, auth/roles, secrets, AI scraping/extraction, and file storage.
- Scheduler: `morning-edition` calls `publishMorningEdition` daily at 07:00 in `America/Sao_Paulo`.
- Current app remains the production source until the replacement has passed validation.

## API contract to preserve

| Legacy route | Access | Replacement |
| --- | --- | --- |
| `GET /api/edition` | owner-only | `GET /api/v1/edition/latest` |
| `POST /api/edition/refresh` | owner-only | `POST /api/v1/edition/refresh` |
| `GET /api/pulse` | owner-only | `GET /api/v1/dashboard/metrics` |
| `POST /api/articles/feedback` | owner-only | `POST /api/v1/articles/feedback` |
| `GET /feed.xml` | public | Preserve as public RSS; never include personal agenda |

The replacement must retain RSS article source links, published dates, and editorial summaries.

## Legacy persistence to export and reconcile

- `issues/YYYY-MM-DD.json`: daily edition snapshots.
- `history/articles.json`: used-story history and ratings.
- The app also keeps reader state in browser local storage:
  - `atrito-saved-stories-v2`
  - `atrito-read-stories-v2`
  - `atrito-saved-issues-v1`
  - `atrito-ratings-v1`

Server-side history must be exported from AppDeploy before cutover. Browser-local values are device-specific and need an explicit import/export path; they cannot be recovered from the server snapshot alone.

## Code that must not be copied into the public repository

The legacy backend currently embeds the reader profile and personal agenda as constants. Move those values into private, authenticated configuration in Supabase. Do not commit the values, local agenda files, production editions, history exports, API credentials, or Supabase service-role credentials.

## Replacement adapters

| Legacy capability | Target |
| --- | --- |
| AppDeploy auth | Supabase Auth; enforce authorization server-side |
| AppDeploy storage | Supabase PostgreSQL + private Storage |
| AppDeploy RSS scraping | RSS/HTTP adapters with timeouts and URL/SSRF validation |
| AppDeploy AI extraction | Replaceable server-side AI provider adapter |
| AppDeploy Parallel secret lookup | Vercel environment secret; never expose to browser |
| AppDeploy cron | One Vercel Cron/Workflow authority at 10:00 UTC (07:00 São Paulo); do not run both schedulers |

Parallel discovery remains supplementary. Deterministic feed collection, normalization, URL canonicalization, deduplication, freshness checks, and event-date validation should run before paid AI calls.

## Cutover gates

1. Provision Supabase and connect its generated environment variables to a Vercel project.
2. Implement schema, RLS, adapters, routes, and the scheduled workflow.
3. Export original AppDeploy data unchanged; record hashes and record counts before import.
4. Reconcile editions, history, feedback, preferences, and timezone handling.
5. Run the old and new edition generators in parallel without publishing twice.
6. Validate privacy, RSS, mobile reading, archive/offline behavior, and failure recovery.
7. Switch the 07:00 trigger once; keep AppDeploy available for rollback until the first week is accepted.
8. Only then revoke old credentials and retire AppDeploy.

## External setup at the time of this inventory

- Public GitHub repository: `brtrombin/atrito`.
- Work branch: `migration/foundation`.
- Vercel team authorization was granted.
- The note that no Vercel project or Supabase integration existed was true only when this inventory was written. It is superseded by the current project configuration and must not guide deployment work.
