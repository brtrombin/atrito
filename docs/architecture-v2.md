# Arquitetura Atrito v2

## Componentes
- Next.js 16 App Router para SSR, interface e APIs privadas.
- Supabase Auth para sessão SSR em cookies, com Proxy de refresh em cada requisição protegida.
- Supabase Postgres com RLS, edições, artigos, feedback, salvos, preferências e agendas.
- Vercel Cron, às 10:00 UTC, equivalente a 07:00 em America/Sao_Paulo.
- Vercel Workflow SDK para pesquisa e publicação em etapas duráveis.
- RSS Parser para ingestão independente por fonte.
- Parallel Responses API para pesquisa complementar com evidências.

## Pipeline
1. Cron valida CRON_SECRET e apenas inicia o workflow.
2. Workflow resolve o usuário e verifica idempotência e edição publicada.
3. RSS é coletado em paralelo, com falha isolada por feed.
4. Canonicalização, janela temporal, classificação e deduplicação determinísticas.
5. Pesquisa recebe apenas dados públicos e preferências editoriais, nunca agenda pessoal.
6. Retorno estruturado precisa apresentar citações URL e dados mínimos.
7. Validador exige URL citada ou candidato RSS, data válida, resumo na faixa correta, seção, fonte e limite de palavras.
8. Eventos culturais exigem URL oficial citada, data e local.
9. SQL publica edição e relações atomicamente, com lock por usuário e data.
10. Falha registra execução e preserva a edição válida anterior.

## Banco
Migration 0004 é aditiva. Tabelas novas usam prefixo atrito_v2_, mantendo schema anterior intocado. Preferências usam versões de configuração; função de publicação é transacional e restrita a service_role.

## Autenticação e privacidade
Sessions SSR usam cookies e refresh no Proxy do Next.js 16. As páginas validam o usuário pelo Auth; RLS limita registros ao proprietário. Service role permanece server-only. Agenda privada nunca vai a serviços externos nem ao RSS.

## Segredos
Preferir SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e SUPABASE_SERVICE_ROLE_KEY. Fallback temporário para nomes VITE_SUPABASE_* atuais. PARALLEL_API_KEY, CRON_SECRET e credenciais de login são somente servidor.

## Implantação
Desenvolver em branch isolada e Preview. Não substituir produção antes de validar build, login, banco, workflow, cron, RSS, isolamento de dados e logs.
