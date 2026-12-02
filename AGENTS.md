# Atrito, instruções permanentes

## Objetivo
Revista pessoal diária em português brasileiro, com jornalismo, cultura, pensamento e agenda verificável. Não é agregador genérico.

## Arquitetura
- Next.js 16 App Router, React e TypeScript.
- Vercel para aplicação, rotas privadas, cron e Workflow SDK.
- Supabase Postgres e Auth, sessões SSR por cookies.
- Vercel Workflow SDK para execução editorial durável.
- Cron diário às 07:00 em America/Sao_Paulo, apenas inicia o workflow.
- RSS público em /feed.xml, sem dados privados.

## Segurança
- Segredos somente no servidor, nunca usar NEXT_PUBLIC em chaves privadas.
- Verificar identidade com supabase.auth.getUser().
- RLS nas tabelas com dados de usuário.
- Não confiar em user_id recebido do navegador.
- Service role apenas em módulos server-only.
- Nunca enviar agenda pessoal, notas pessoais ou dados identificáveis a serviços de pesquisa.
- Não colocar dados privados em RSS, páginas públicas ou logs.
- Validar URLs, aceitar HTTP/HTTPS e evitar SSRF.
- Não publicar edição incompleta nem substituir edição válida em caso de erro.

## Regras editoriais
Seções: Rio Grande do Sul, Brasil, Mundo, Ensaios, Artigos & vídeos. América Latina integra Mundo.
Abertura: 70–100 palavras. Editorial de seção: 30–50 palavras quando houver itens, vazio se não houver.
Notícias: 90–140 palavras, dois parágrafos. Ensaios: 20–100. Artigos e vídeos: 30–120.
Notícias: até 48 horas. Ensaios: até 72 horas, fallback limitado. Artigos e vídeos: últimos 7 dias, preferir 72 horas.
Links diretos, fonte, data e região verificáveis. Nunca inventar fatos, datas, preços, horários ou eventos.
Traduzir títulos estrangeiros. Evitar repetição, pautas genéricas e clichês.

## Engenharia
- Parsing, canonicalização, deduplicação e validação determinísticos antes de IA.
- Colocar efeitos colaterais em etapas duráveis do workflow.
- Escritas idempotentes e publicação transacional.
- Falha isolada de RSS não derruba toda a edição.
- Falha de IA, validação ou timeout preserva a última edição válida.
- Mudanças pequenas, testes focados e logs sem segredos.
- Validar TypeScript, testes, build e deployment preview antes de promoção.
