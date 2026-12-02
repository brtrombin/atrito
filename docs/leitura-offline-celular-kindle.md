# Leitura offline: celular agora, Kindle depois

Status: especificação para implementação, 2 de dezembro de 2026.
Escopo: app atual em `main` (React/Vite + Nitro na Vercel + Supabase). O PR #3 (Next.js) não faz parte disto.

## Objetivo

1. **Fase A, celular:** abrir o Atrito no celular sem internet e ler a edição do dia completa: abertura, editoriais, resumos, matéria completa (`editorial_body`), agenda do Radar POA e artigos guardados.
2. **EPUB diário (agora):** gerado do mesmo pacote, baixado às 06:00 pelo Atalhos no iPhone e, depois, pelo Kindle com KOReader. Desenhado para rolagem contínua.

Regra de ouro: **um único formato de dados (o "pacote da edição") alimenta o celular e o Kindle.** A interface do celular e o gerador de EPUB são só dois leitores desse pacote.

## O que já existe (não refazer)

- `src/lib/offline.ts` grava a última edição no IndexedDB e a interface lê dela antes da rede.
- `editorial_body` (650–1.000 palavras, parágrafos separados por linha em branco, texto puro) já vem na edição. Isso é o conteúdo da matéria completa offline. O Supabase já guarda todas as edições: ele é o arquivo histórico.
- `public/sw.js` guarda o shell (`/`, manifest, ícone) e `/assets/*`.
- Radar POA vem de `raw.githubusercontent.com/brtrombin/atrito/radar-calendario/radar-eventos-poa.md`. **Fonte de verdade dos eventos. Não alterar a branch `radar-calendario` nem o arquivo.**

## Lacunas da Fase A

| # | Lacuna | Hoje | Alvo |
|---|---|---|---|
| A1 | Celular guarda o que não deve | chave única `latest-edition` | **o celular guarda só a edição do dia** (mais os artigos guardados). Ao gravar a nova, apagar do aparelho o pacote e as imagens da anterior. O arquivo histórico vive **só no Supabase** (tabelas `editions`/`edition_articles`, que já existem) e é consultado online numa tela "Arquivo" |
| A2 | Formato acoplado à tela | o objeto `Edition` da API é o que vai para o IndexedDB | criar o **pacote da edição v1** (abaixo) e gravar o pacote |
| A3 | Imagens não funcionam offline | `<img src>` externo | baixar a imagem de capa de cada matéria para a Cache API (`atrito-images-v1`) ao salvar o pacote; se falhar, mostrar sem imagem. Limitar a ~300 KB por imagem |
| A4 | Primeiro acesso offline frágil | SW faz cache de `/` só após navegar | pré-cache do `index.html` e dos assets gerados pelo build (lista de arquivos no SW gerada no build) |
| A5 | Sem indicação de estado | aviso genérico | linha discreta no topo: "Edição de DD/MM no aparelho" (ou "baixando…"). Só informação, sem ação do usuário |
| A7 | iOS pode apagar dados de PWA não usado | não tratado | pedir `navigator.storage.persist()` e explicar na tela de configurações: instalar na Tela de Início |
| A8 | Download depende de abrir o app | só baixa quando abre | **pré-download às 7h sem abrir o app**, ver seção abaixo |

## Pré-download às 7h (requisito principal)

Princípio: **offline é o comportamento padrão e automático.** Nenhum botão, opção ou configuração para "salvar para ler offline". Toda edição publicada vai para o aparelho sozinha.

Objetivo: ao abrir o app às 7h, a edição do dia já está inteira no aparelho, mesmo sem internet naquele momento.

Limitação real: um PWA não roda em segundo plano num horário fixo. No iPhone não há sincronização periódica; no Android (Chrome) existe Periodic Background Sync, mas o horário não é garantido. Por isso, três camadas:

1. **Web Push disparado pelo servidor (principal).** Ao publicar a edição (cron das 07:00), o servidor manda um push para os aparelhos inscritos. No `push` do service worker: baixar o pacote do dia e as imagens, gravar no IndexedDB/Cache API, apagar a edição anterior do aparelho e **só então** mostrar a notificação "Atrito de DD/MM pronto para ler offline". Funciona em iPhone com iOS 16.4+ **com o app instalado na Tela de Início** e notificações permitidas. O iOS dá pouco tempo ao service worker, então o pacote precisa ser enxuto (texto puro; imagens limitadas e opcionais, baixadas depois do texto).
   - Autenticação no service worker: o SW não lê o `localStorage`. Criar um **token de dispositivo** (revogável, só leitura do pacote do dono) gravado no IndexedDB na inscrição do push. Tabela `device_subscriptions` com endpoint, chaves, token hash, `last_delivered_at`, `last_downloaded_at`.
   - O SW confirma o download com `POST /api/v1/devices/ack` para o servidor saber se o aparelho baixou.
   - Chaves VAPID só no servidor (variáveis de ambiente da Vercel).
2. **Atalho do iPhone (reforço).** Documentar na tela de configurações uma automação pessoal do app Atalhos, "Hora do dia 06:55, executar imediatamente", que abre o Atrito. Abrir o app já dispara o download. Não depende de push.
3. **Ao abrir (último recurso).** Se o pacote do dia não estiver no aparelho, baixar imediatamente e mostrar a edição anterior só enquanto isso; se estiver offline, mostrar a última que houver e avisar.

Rotação no aparelho: a edição nova substitui a anterior só depois de gravada e validada por completo (nunca apagar antes de ter a nova). Artigos guardados ficam no aparelho até o usuário remover, e também são registrados no Supabase.

## Pacote da edição v1 (contrato compartilhado celular/Kindle)

Endpoint novo, autenticado: `GET /api/v1/edition/:date/package` (e `latest`). Resposta JSON:

```json
{
  "format": "atrito-edition",
  "version": 1,
  "issue_date": "2026-12-03",
  "generated_at": "2026-12-03T10:04:00Z",
  "title": "Atrito",
  "opening": "texto da abertura",
  "sections": [
    {
      "id": "rs",
      "title": "Rio Grande do Sul",
      "editorial": "texto do editorial",
      "articles": [
        {
          "id": "uuid",
          "title": "título em português",
          "original_title": "",
          "source_name": "Sul21",
          "url": "https://...",
          "published_at": "2026-12-02T18:00:00-03:00",
          "summary": "resumo, parágrafos separados por linha em branco",
          "body": "matéria completa, parágrafos separados por linha em branco",
          "reading_minutes": 4,
          "image": { "url": "https://...", "alt": "..." },
          "paywall": false
        }
      ]
    }
  ],
  "agenda": [
    { "title": "", "starts_on": "2026-12-05", "ends_on": "2026-12-05", "starts_at": null,
      "venue": "", "url": "", "source_name": "", "confidence": "high" }
  ],
  "private_agenda": []
}
```

Regras do pacote:

- **Texto puro com parágrafos separados por `\n\n`.** Nada de HTML, markdown ou JSX no conteúdo. Isso é o que torna a conversão para EPUB trivial e segura.
- `private_agenda` só vai no pacote autenticado do dono. Nunca no RSS, nunca em endpoint público, nunca no EPUB sem autenticação.
- `agenda` vem do Radar POA como hoje; o pacote só serializa, não reinterpreta.
- Campos opcionais ficam vazios, não inventados.
- Mudanças incompatíveis exigem `version: 2`; o app precisa ler v1 para sempre.
- Validar o pacote com schema (zod ou JSON Schema) no servidor antes de responder e no cliente antes de gravar.

## EPUB diário para leitura contínua (entra AGORA, serve celular e Kindle)

Decisão de 02/12/2026: o EPUB sai da Fase B e entra nesta entrega. É a garantia de "baixado de madrugada" no iPhone (Atalhos roda em horário fixo; o push do PWA o iOS pode pular) e é o mesmo arquivo que o Kindle vai baixar depois.

### Geração

- `GET /api/v1/edition/:date.epub` e `/api/v1/edition/latest.epub`, gerados **a partir do pacote v1**, autenticados por token de dispositivo (header `Authorization: Bearer`), nunca públicos se houver `private_agenda`.
- Gerar e guardar no Supabase Storage privado na publicação da edição (07:00); o endpoint só serve o arquivo pronto. Nome: `atrito-YYYY-MM-DD.epub`.
- EPUB 3 válido (rodar `epubcheck` no CI com um pacote de exemplo), com `nav.xhtml` e fallback `toc.ncx`.
- Tamanho alvo abaixo de 2 MB; imagens opcionais, JPEG em até 800 px de largura.

### Pensado para tela contínua (rolagem), não paginação

- **Um único XHTML com a edição inteira** no spine. Rolagem sem quebra entre seções e sem "fim de capítulo". O índice (`nav`) aponta para âncoras dentro desse arquivo.
- Metadado `<meta property="rendition:flow">scrolled-continuous</meta>` e `rendition:layout` = `reflowable`.
- Proibido `page-break-*`/`break-before` forçado, altura fixa, `position`, colunas, tabelas de layout e larguras em px.
- Ordem: cabeçalho (Atrito · data por extenso · tempo total de leitura) → abertura → índice compacto clicável (seção, título, minutos) → agenda do Radar POA em lista curta (data, hora se houver, título, local) → seções. Cada seção: nome em versalete + editorial. Cada matéria: linha de contexto (fonte · data · min), título, resumo em destaque, matéria completa, linha final com "fonte original" (link) e "↑ índice".
- Separação visual por espaço e um fio fino entre matérias, para a rolagem ter respiro e marcos claros sem depender de página.
- Tipografia que **respeita o leitor**: não fixar `font-family` nem cor de fundo no corpo; tamanhos em `em`; `line-height: 1.5`; `hyphens: auto` com `lang="pt-BR"`; cores com `currentColor` para funcionar em modo escuro, sépia e e-ink.
- Links internos e de volta ao índice em toda matéria, porque em rolagem longa o "voltar" é o principal meio de navegação.
- Sem JavaScript, sem fontes embutidas, sem CSS que dependa de leitor específico.

### Entrega no iPhone

- Automação pessoal do app Atalhos, "Hora do dia 06:00, executar imediatamente": baixa `latest.epub` com o token, salva em `iCloud Drive/Atrito/` substituindo o do dia anterior. O dia anterior fica no Supabase.
- Abrir no app de leitura com modo de rolagem contínua (Apple Books tem "Rolagem" nas opções de tema). Validar no primeiro teste se o Books importa sozinho a partir do Atalhos; se não importar sem desbloqueio, usar um leitor que leia direto da pasta do iCloud. **Este ponto precisa de teste real no aparelho antes de fechar.**
- Entregar o arquivo `.shortcut` ou o passo a passo exato em `docs/atalho-iphone.md`.

### Kindle (depois, mesmo arquivo)

- O Kindle modificado roda um agendamento local (cron do jailbreak) às 06:00 que baixa o mesmo `latest.epub` com outro token de dispositivo e apaga o do dia anterior. KOReader tem modo de rolagem contínua, então o mesmo layout serve.

## Critérios de aceite da Fase A

1. Teste das 7h: celular com o app fechado recebe o push da edição; depois disso, em modo avião, o app abre com a edição do dia completa (matéria completa e agenda). O PR descreve o teste num iPhone real.
2. O aparelho só tem a edição do dia e os guardados; a do dia anterior foi apagada do aparelho e continua acessível online pela tela "Arquivo" (vinda do Supabase).
3. Imagens baixadas aparecem offline; as que falharam não quebram o layout.
4. Artigos guardados continuam disponíveis offline e não somem com a limpeza das edições antigas.
5. Nenhum dado da agenda pessoal aparece sem login nem no RSS.
6. A identidade visual atual não muda, exceto o indicador discreto e a tela "Arquivo". **Não existe botão de baixar ou salvar para offline: o download é sempre automático.**
7. Testes: unitários para o schema do pacote, para a troca da edição do dia no aparelho (nunca apagar a anterior antes de gravar a nova) e para o parser de parágrafos; teste manual descrito no PR com celular em modo avião.
8. EPUB do dia passa no `epubcheck`, abre em modo rolagem no Apple Books sem quebra entre seções, e o Atalho das 06:00 baixa o arquivo com o iPhone bloqueado.
9. `npm ci`, `npm run typecheck`, `npm test` e `npm run build` passam, e o servidor gerado sobe localmente (`node .output/server/index.mjs`) com `GET /` e `GET /api/v1/health` em 200.

## Fora de escopo

PR #3 (Next.js), troca de stack, mudança visual do app, alteração do Radar POA, automação do Kindle.
