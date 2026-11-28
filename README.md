# Atrito

Revista matinal pessoal para celular, com painel do dia, agenda e uma seleção de notícias, matérias e ensaios em português.

Produção: [atrito-ten.vercel.app](https://atrito-ten.vercel.app/)

## Como funciona

- **Interface:** React + Vite, com biblioteca local para edições e artigos guardados no aparelho.
- **API e publicação:** Vercel, com dados persistidos no Supabase.
- **Pesquisa editorial:** feeds RSS independentes e pesquisa web do Parallel; a busca no Substack complementa a pauta e segue o mapa privado de interesses. O Substack do próprio usuário serve como referência editorial, não como fonte de artigos.
- **Edição diária:** Vercel Cron chama `/api/v1/cron/daily` às 10:00 UTC, que corresponde a 07:00 em `America/Sao_Paulo`. A rota exige `CRON_SECRET`, evita iniciar uma segunda edição automática na mesma data e inicia o workflow durável.
- **Nova pesquisa manual:** dentro do app, `Atualizar` solicita novamente a senha compartilhada antes de iniciar outra apuração.
- **Histórico e feedback:** artigos, edições e avaliações ficam no banco; as notas de leitura orientam a seleção futura.

## Acesso e segredos

O login usa uma senha compartilhada. Ela é validada no servidor por `/api/v1/auth/login` e nunca deve ser incluída no Git, no bundle do navegador ou em logs. A senha para atualizar a edição manualmente é a mesma senha de acesso.

Configure valores em **Vercel → Project → Settings → Environment Variables** e marque os segredos como sensíveis. `.env.example` contém apenas nomes de variáveis vazios. Não coloque agenda pessoal, perfil editorial privado, credenciais Supabase, token Parallel nem cópias de edições privadas no repositório público.

| Variável | Uso | Segredo? |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Endereço do projeto Supabase | Não |
| `NEXT_PUBLIC_VITE_SUPABASE_PUBLISHABLE_KEY` | Cliente Supabase do navegador | Não |
| `VITE_SUPABASE_SECRET_KEY` | Acesso administrativo Supabase no servidor | Sim |
| `ATRI_TO_SHARED_LOGIN_EMAIL` | Identificador da conta compartilhada no Supabase | Sim |
| `ATRI_TO_SHARED_LOGIN_PASSWORD` | Senha compartilhada do app e das atualizações manuais | Sim |
| `CRON_SECRET` | Autorização da chamada diária do Vercel Cron | Sim |
| `PARALLEL_API_KEY` | Pesquisa editorial do Parallel no servidor | Sim |
| `ATRI_TO_EDITORIAL_PROFILE` | Mapa privado de interesses | Sim |
| `ATRI_TO_EVENT_RADAR_MD` | Agenda pessoal autorizada, sem notas de contexto | Sim |
| `ATRI_TO_CULTURAL_EVENTS` | Snapshot de eventos culturais públicos | Sim |
| `ATRI_TO_ICAL_URL` | Feed privado opcional do Calendário iCloud | Sim |

Alterações em variáveis da Vercel só entram em vigor em uma nova implantação. Consulte a [documentação de variáveis de ambiente da Vercel](https://vercel.com/docs/environment-variables/managing-environment-variables).

## Rotas principais

| Rota | Função |
| --- | --- |
| `POST /api/v1/auth/login` | Valida a senha compartilhada e cria sessão Supabase |
| `GET /api/v1/edition/latest` | Retorna a edição e o estado atual do workflow |
| `POST /api/v1/edition/refresh` | Inicia nova pesquisa manual após conferir sessão e senha |
| `GET /api/v1/dashboard/metrics` | Tempo, dólar e Ibovespa |
| `POST /api/v1/articles/feedback` | Salva nota de 0 a 5 para um artigo |
| `GET /api/v1/cron/daily` | Início idempotente da edição diária; requer `CRON_SECRET` |
| `GET /api/feed` | Feed RSS das edições públicas |

## Desenvolvimento e validação

1. Instale dependências com `npm install`.
2. Copie `.env.example` para `.env.local` e preencha apenas o necessário para o ambiente local. Nunca versione `.env.local`.
3. Execute `npm run dev`.
4. Valide com `npm run typecheck`, `npm test` e `npm run build`.

O horário editorial é sempre calculado em `America/Sao_Paulo`; timestamps persistidos usam UTC. A configuração do cron deve permanecer em `vercel.json` para evitar horários locais ambíguos.

## Privacidade e operação

- O perfil editorial e a agenda pessoal ficam apenas em segredos do servidor. Não envie dados pessoais ao Parallel.
- Envie à pesquisa somente texto público de RSS, URLs públicas e sinais editoriais não identificáveis.
- A pesquisa deduplica URLs, confere atualidade e consulta o histórico e as avaliações antes de selecionar textos.
- Uma execução automática publicada por data não é substituída por outra chamada automática. Uma atualização manual autenticada pode gerar uma nova versão.
- A agenda cultural pública e a agenda pessoal são fontes separadas. O feed RSS público nunca deve incluir compromissos pessoais.

## Engineering references

See the [product and operations knowledge base](docs/knowledge-base/reading-and-release.md) for adjacent reader projects, Git practices, local validation, deployment economics, and cron operations.
