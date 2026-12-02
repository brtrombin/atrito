# Atrito v2

Revista matinal pessoal, em português brasileiro, com curadoria de notícias, ensaios, artigos, vídeos e agenda cultural a partir de um mapa editorial de interesses.

## Nova implementação

A reconstrução parte de uma base independente do frontend e das rotas antigas:

- **Next.js 16 + React + TypeScript**, aplicação e rotas server-side.
- **Supabase**, autenticação, Postgres e políticas RLS.
- **Vercel Workflow SDK**, pipeline editorial durável com etapas independentes e retry.
- **Vercel Cron**, início diário às 07:00 em America/Sao_Paulo.
- **RSS + Parallel**, coleta, pesquisa complementar e síntese editorial com evidências.

O desenvolvimento ocorre na branch `rebuild/nextjs-foundation`. A versão atualmente no ar permanece intacta até validação e promoção explícita.

## Produto

Seções: Rio Grande do Sul, Brasil, Mundo, Ensaios e Artigos & vídeos. América Latina integra Mundo. Abertura editorial de 70–100 palavras, editoriais de seção de 30–50 palavras, notícias de 90–140 palavras em dois parágrafos, ensaios de 20–100 palavras e descobertas de 30–120 palavras.

A curadoria prioriza fotografia, pensamento e política, design, escrita, filosofia, tecnologia, música, audiovisual, cultura, ciência, corpo, gastronomia e agenda cultural de Porto Alegre e do Rio Grande do Sul. Consulte [docs/product-spec.md](docs/product-spec.md).

## Execução local

1. Use Node.js 24.
2. Execute `npm install`.
3. Copie `.env.example` para `.env.local` e preencha as variáveis necessárias.
4. Aplique `supabase/migrations/0004_atrito_v2.sql` no projeto Supabase.
5. Execute `npm run dev`.

Validação: `npm run typecheck`, `npm test` e `npm run build`.

## Operação

O cron apenas inicia o workflow. O workflow coleta RSS em paralelo, normaliza e deduplica candidatos, pesquisa e sintetiza a pauta, valida datas, links, evidências e limites editoriais, e só então publica a edição numa transação SQL. Se a geração falhar, a edição válida anterior permanece publicada.

O RSS público fica em `/feed.xml`. A agenda pessoal nunca é incluída no RSS nem enviada a serviços externos de pesquisa.
## Preview

A branch `rebuild/nextjs-foundation` usa uma variável `ATRI_TO_SHARED_LOGIN_PASSWORD` exclusiva do ambiente Preview e vinculada a esta branch. Ela não substitui a credencial do ambiente Production.
