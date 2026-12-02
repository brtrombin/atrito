# Arquitetura Atrito v2

## Componentes
- Next.js 16 App Router para SSR, interface, autenticação e API.
- Supabase Auth para sessões SSR por cookies.
- Supabase Postgres com RLS, dados editoriais, feedback, salvos e agendas.
- Vercel Cron, às 10:00 UTC, equivalente a 07:00 em America/Sao_Paulo.
- Vercel Workflow SDK para pesquisa e publicação em etapas duráveis.
- RSS Parser para ingestão.
- Parallel Responses API para pesquisa complementar e síntese estruturada.

## Pipeline
1. Cron valida CRON_SECRET e apenas inicia workflow.
2. Workflow resolve o usuário e verifica idempotência e edição publicada.
3. RSS é coletado em paralelo, com falha isolada por feed.
4. Normalização, janela de publicação, canonicalização e deduplicação determinísticas.
5. Pesquisa recebe somente dados públicos e perfil editorial, nunca agenda pessoal.
6. A pesquisa devolve conteúdo estruturado e citações URL.
7. Validador exige URL citada ou candidato RSS, data válida, resumo com tamanho correto, seção, fonte e diversidade.
8. Eventos culturais precisam de URL oficial citada, data e local.
9. SQL publica edição e relações atomicamente.
10. Falha registra execução como failed e mantém edição válida anterior.

## Banco
Migration 0004 é aditiva. Tabelas novas usam prefixo atrito_v2_, mantendo as tabelas antigas intocadas. A função SQL de publicação é transacional e acessível apenas por service_role.

## Segredos
Preferir SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e SUPABASE_SERVICE_ROLE_KEY. Fallback temporário para nomes VITE_SUPABASE_* atuais. PARALLEL_API_KEY, CRON_SECRET, credenciais de login e agenda pessoal apenas no servidor.

## Implantação
Desenvolver em branch isolada e preview. Não substituir a produção antes de validar build, login, banco, workflow, cron, RSS, isolamento de dados pessoais, experiência mobile e logs.
