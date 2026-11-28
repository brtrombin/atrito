# Atrito: base de conhecimento de produto e operação

Este documento registra referências de projetos parecidos e decisões práticas para evoluir o Atrito. Ele é uma base comparativa; as prioridades do usuário continuam definindo o produto.

## Projetos de referência

| Projeto | O que resolve | O que vale observar no Atrito |
| --- | --- | --- |
| [FreshRSS](https://github.com/FreshRSS/FreshRSS) | Agrega RSS/Atom em uma caixa de leitura própria, com organização e extensões. | Coletores previsíveis, feeds portáveis e separação entre coleta e interface. Não substitui a curadoria editorial da revista. |
| [Miniflux](https://github.com/miniflux/v2) | Leitor RSS focado em leitura cronológica, histórico e integrações com apps. | Fluxos simples de lido/não lido, histórico e sincronização com clientes. Usar como referência de leitura, não como motor editorial. |
| [Readeck](https://readeck.org/) | Guarda páginas para leitura posterior e preserva uma cópia legível. | A biblioteca precisa ser um destino de leitura durável, com cópia offline útil e origem claramente atribuída. |

## Decisões para o Atrito

- O Atrito é uma revista gerada uma vez por manhã: descoberta, seleção, tradução, edição e publicação são um fluxo; o app é a biblioteca para ler e avaliar.
- RSS dá uma lista de candidatos. Pesquisa web complementa descoberta e ensaios. Cada texto publicado precisa ter URL canônica, fonte e data; o histórico e as notas participam da seleção.
- Guardar no banco artigos, versões da edição e avaliações; manter cópia offline local no aparelho. A agenda pessoal não entra em feed público nem em conteúdo enviado à pesquisa.
- O gatilho diário só inicia um workflow idempotente. A edição é publicada pelo workflow e o status final fica no banco, para que uma repetição do cron não gere duplicatas.
- A senha compartilhada do app pode ser curta porque é validada no servidor. A credencial de Supabase é derivada com HMAC usando material que existe só no servidor; ela nunca vai ao navegador nem ao Git.

## Operação e economia de implantação

- Rodar `typecheck`, testes e build localmente antes de publicar. Uma pesquisa editorial real consome créditos externos; não usar atualização manual para validar apenas a interface ou as rotas.
- Agrupar mudanças relacionadas em um commit pequeno e revisável. Evitar commits por arquivo: cada push em `main` pode iniciar um build e uma implantação da Vercel.
- O build da Vercel está ligado ao GitHub `main`. Publicar uma única vez depois que todas as verificações locais passarem.
- Manter artefatos gerados (`.output`, `dist`, `coverage`) fora do Git. Não adicionar arquivos de ambiente preenchidos, preferências privadas, agenda pessoal, edições privadas ou credenciais.
- O GitHub Actions é útil para validação em `push`/pull request. Não é o backup primário do cron: o GitHub documenta que eventos agendados podem atrasar sob carga ou ser descartados; Pages publica arquivos estáticos, não substitui API, banco nem workflow.
- Em produção, Vercel Cron chama `/api/v1/cron/daily` às `10:00 UTC` (`07:00` em `America/Sao_Paulo`). A rota exige `Authorization: Bearer $CRON_SECRET`; a implantação precisa estar em produção para registrar o cron.

## Referências oficiais de operação

- [Git: estados e área de staging](https://git-scm.com/book/en/v2/Getting-Started-What-is-Git): selecionar o conteúdo da próxima mudança antes de criar o snapshot do commit.
- [Git: gravar mudanças](https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository): commits registram snapshots revisáveis do projeto.
- [GitHub Actions: eventos agendados](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows): cron usa UTC por padrão e pode atrasar em períodos de carga.
- [GitHub Actions: solução de problemas de schedule](https://docs.github.com/en/actions/how-tos/troubleshoot-workflows): horários no início da hora têm maior risco de atraso ou perda.
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site): publica sites estáticos a partir do repositório.
- [Vercel Cron: quickstart](https://vercel.com/docs/schedules/cron-jobs/quickstart) e [gestão e proteção](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs): cron deve estar no `vercel.json`, usar segredo no header e ser implantado para produção.
- [Vercel CLI: testar Cron](https://vercel.com/docs/cli/crons): `vercel crons run /api/v1/cron/daily` dispara um cron já implantado, sem esperar o horário programado.

## Registro de aprendizado

- Senhas compartilhadas curtas falham quando são passadas diretamente ao Supabase Auth porque a política exige no mínimo 6 caracteres. O servidor agora deriva uma credencial interna longa; o usuário continua digitando apenas a senha escolhida para o Atrito.
- O health check confirma que o banco está acessível, mas não prova que o login funciona. Verificar a interface autenticada e o log de `/api/v1/auth/login` separadamente.
- Um cron `READY` no projeto confirma publicação da configuração, não sucesso da edição. Confirmar execução pelo status `workflow_runs` e edição de hoje no banco após cada disparo.
