# Leitura offline: celular agora, Kindle depois

Status: especificação para implementação, 2 de dezembro de 2026.
Escopo: app atual em `main` (React/Vite + Nitro na Vercel + Supabase). O PR #3 (Next.js) não faz parte disto.

## Objetivo

1. **Fase A, celular:** abrir o Atrito no celular sem internet e ler as últimas edições completas: abertura, editoriais, resumos, matéria completa (`editorial_body`), agenda do Radar POA e artigos guardados.
2. **Fase B, Kindle (depois):** gerar um EPUB diário a partir do **mesmo pacote** da Fase A, para ler no Kindle com KOReader. A Fase B não pode exigir mudar o formato definido na Fase A.

Regra de ouro: **um único formato de dados (o "pacote da edição") alimenta o celular e o Kindle.** A interface do celular e o gerador de EPUB são só dois leitores desse pacote.

## O que já existe (não refazer)

- `src/lib/offline.ts` grava a última edição no IndexedDB e a interface lê dela antes da rede.
- `editorial_body` (650–1.000 palavras, parágrafos separados por linha em branco, texto puro) já vem na edição. Isso é o conteúdo da matéria completa offline.
- `public/sw.js` guarda o shell (`/`, manifest, ícone) e `/assets/*`.
- Radar POA vem de `raw.githubusercontent.com/brtrombin/atrito/radar-calendario/radar-eventos-poa.md`. **Fonte de verdade dos eventos. Não alterar a branch `radar-calendario` nem o arquivo.**

## Lacunas da Fase A

| # | Lacuna | Hoje | Alvo |
|---|---|---|---|
| A1 | Só 1 edição offline | chave única `latest-edition`, sobrescrita | guardar as **últimas 7 edições** por data (`edition:YYYY-MM-DD`), apagar as mais antigas; guardados nunca expiram |
| A2 | Formato acoplado à tela | o objeto `Edition` da API é o que vai para o IndexedDB | criar o **pacote da edição v1** (abaixo) e gravar o pacote |
| A3 | Imagens não funcionam offline | `<img src>` externo | baixar a imagem de capa de cada matéria para a Cache API (`atrito-images-v1`) ao salvar o pacote; se falhar, mostrar sem imagem. Limitar a ~300 KB por imagem |
| A4 | Primeiro acesso offline frágil | SW faz cache de `/` só após navegar | pré-cache do `index.html` e dos assets gerados pelo build (lista de arquivos no SW gerada no build) |
| A5 | Sem indicação de estado | aviso genérico | mostrar "Salvo para ler offline · edição de DD/MM" e um seletor das edições salvas |
| A6 | Sem baixar sob demanda | só ao abrir | botão "Baixar para ler offline" que força o download do pacote do dia e das imagens |
| A7 | iOS pode apagar dados de PWA não usado | não tratado | pedir `navigator.storage.persist()` e explicar na tela de configurações: instalar na Tela de Início |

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

## Fase B, Kindle (não implementar agora, só não bloquear)

- `GET /api/v1/edition/:date.epub` gerado **a partir do pacote v1**: um XHTML por seção, só `h1/h2/p/blockquote`, CSS mínimo, sem JS, imagens em tons de cinza opcionais, índice navegável.
- Entrega no Kindle com KOReader: catálogo OPDS autenticado simples (`/opds`) listando os EPUBs dos últimos 7 dias, ou sincronização por pasta. Decidir quando o mod do Kindle estiver definido.
- Por isso a Fase A **não pode** depender de nada que só exista na interface (estado React, CSS, componentes) para montar o conteúdo.

## Critérios de aceite da Fase A

1. Com o celular em modo avião, o app instalado abre e mostra a edição mais recente baixada, com matéria completa e agenda.
2. As 7 últimas edições baixadas aparecem num seletor e abrem offline.
3. Imagens baixadas aparecem offline; as que falharam não quebram o layout.
4. Artigos guardados continuam disponíveis offline e não somem com a limpeza das edições antigas.
5. Nenhum dado da agenda pessoal aparece sem login nem no RSS.
6. A identidade visual atual não muda, exceto o seletor de edições e o indicador offline.
7. Testes: unitários para o schema do pacote, para a rotação das 7 edições e para o parser de parágrafos; teste manual descrito no PR com celular em modo avião.
8. `npm ci`, `npm run typecheck`, `npm test` e `npm run build` passam, e o servidor gerado sobe localmente (`node .output/server/index.mjs`) com `GET /` e `GET /api/v1/health` em 200.

## Fora de escopo

PR #3 (Next.js), troca de stack, mudança visual, alteração do Radar POA, geração de EPUB.
