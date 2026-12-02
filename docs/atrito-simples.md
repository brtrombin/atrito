# Atrito simples: especificação v3

Status: decisão de 2 de dezembro de 2026. Substitui a arquitetura web (Vercel, Workflow SDK, Supabase, login, PWA). O sistema atual continua rodando até o novo produzir edições boas; só então é desligado, com o ok do Bruno.

## O que importa (critério de sucesso)

Toda manhã, às 06:00, o celular já tem um EPUB com quatro blocos, nesta ordem:

1. **Teu dia.** Compromissos de hoje dos calendários "Nosso calendário" e "Pessoal" (iCloud), com hora e local. Se houver algo cedo amanhã, uma linha no fim.
2. **Radar POA de hoje.** Eventos do dia vindos do Radar POA. Na quinta e na sexta, também o fim de semana. O Radar é a fonte de verdade dos eventos; não substituir por busca própria.
3. **As notícias mais importantes do dia.** Primeiro importância jornalística (o que qualquer leitor bem informado precisa saber hoje: RS e Porto Alegre, Brasil, Mundo), depois o desempate pelo mapa de interesses. Poucas e boas: até 8.
4. **Artigos e ensaios que valem a leitura.** Escolhidos pelo cruzamento com o mapa de interesses: até 5, com o motivo da escolha em uma linha.

Se não for possível fazer tudo, a prioridade é 1 > 2 > 3 > 4. **Nunca deixar de gerar a edição:** se a IA falhar, gerar o EPUB com os blocos 1 e 2 e as manchetes cruas das fontes.

## Arquitetura

```
GitHub Actions (cron 05:30, repo privado)
  └─ script único (Node ou Python)
       ├─ lê config/interesses.md, config/fontes.yaml, config/regras-editoriais.md
       ├─ baixa calendários iCloud (links ICS em secrets)
       ├─ baixa o Radar POA (raw do repo público, branch radar-calendario)
       ├─ coleta RSS das últimas 36 h, normaliza, deduplica
       ├─ pré-seleção determinística (importância + interesses)
       ├─ IA só nos finalistas (seleção final, resumo, texto completo)
       ├─ gera edicao.json + EPUB
       └─ commit no próprio repo: arquivo histórico
iPhone: automação do Atalhos às 06:00 baixa o EPUB do dia
Kindle (depois): cron local às 06:00 baixa o mesmo EPUB
```

Sem servidor, sem banco, sem login, sem site.

### Repositório

- Novo repositório **privado** `brtrombin/atrito-diario`. Nunca usar o `brtrombin/atrito`, que é **público**.
- Estrutura:

```
config/
  interesses.md          # mapa de interesses (eixos, pesos, criadores, veículos)
  fontes.yaml            # RSS e fontes, migradas do Atrito atual
  regras-editoriais.md   # regras do README atual: não inventar, traduzir títulos etc.
src/                     # o script e o gerador de EPUB
edicoes/AAAA/MM/DD/
  edicao.json
  atrito-AAAA-MM-DD.epub
ultima/atrito.epub       # cópia da edição do dia, URL fixa para o Atalhos e o Kindle
docs/atalho-iphone.md
.github/workflows/diario.yml
```

- O repositório é o arquivo histórico ("banco de dados"). O celular só guarda a edição do dia.

### Agendamento

- `cron: '30 8 * * *'` (05:30 em Porto Alegre) e uma segunda tentativa `'15 9 * * *'` (06:15) que não faz nada se a edição do dia já existe. Também `workflow_dispatch` para rodar à mão.
- Teto de 15 minutos por execução.

### Segredos (GitHub Actions secrets)

- `ICAL_NOSSO_URL`, `ICAL_PESSOAL_URL`: links privados de assinatura dos calendários do iCloud. O Bruno gera e cola. Nunca aparecem em logs nem no EPUB além dos eventos do dia.
- `PARALLEL_API_KEY` (já existe no Atrito atual) ou outra chave de IA. O acesso à IA fica atrás de uma função única, para trocar de fornecedor sem mexer no resto.

### Reaproveitar do Atrito atual (copiar a lógica, não a infraestrutura)

- Prompts e regras editoriais de `workflows/daily-edition.ts`.
- Parser do Radar POA de `workflows/event-radar.ts` e o leitor de iCalendar.
- Lista de fontes RSS.
- Mapa de interesses: README do Atrito e a versão completa em `mapa-de-interesses-bruno.md` (o Bruno fornece).

## Seleção (o coração do sistema)

1. **Coleta:** RSS das últimas 36 h (ensaios e artigos: 7 dias), com limite de tempo por fonte; fonte que falha é pulada e registrada.
2. **Deduplicação:** URL canônica e título parecido.
3. **Importância (notícias):** pontuar por cobertura (quantas fontes diferentes tratam do mesmo assunto), peso da fonte e região (RS e POA primeiro). Cobertura policial rotineira e celebridades valem zero.
4. **Interesses:** pontuar por palavras e entidades do mapa de interesses, com os pesos dos eixos. Serve como desempate nas notícias e como critério principal nos artigos.
5. **IA só no fim:** recebe os 25 finalistas com título, fonte e trecho, devolve a seleção final, o resumo (90–140 palavras) e o texto completo em português (650–1.000 palavras, sem copiar a fonte), dizendo por que cada item entrou. Saída validada por schema; item inválido cai fora, a edição continua.
6. Registrar em `edicao.json`, para auditoria: candidatos, pontos e motivo de cada escolha.

## EPUB para tela contínua

- **Um único XHTML com a edição inteira**, `rendition:flow` = `scrolled-continuous`, reflowable, EPUB 3 válido (`epubcheck` no CI).
- Ordem: cabeçalho (Atrito · data por extenso · tempo de leitura) → índice clicável → os quatro blocos.
- Teu dia e Radar: listas curtas (hora · título · local), sem texto corrido.
- Cada matéria: linha de contexto (fonte · data · min), título em português, resumo em destaque, texto completo, link da fonte original e "↑ índice".
- Separação por espaço e um fio fino; nada de `page-break`, larguras fixas, `position` ou colunas.
- Respeitar o leitor: sem `font-family` e sem cor de fundo fixas, tamanhos em `em`, `line-height: 1.5`, `hyphens: auto`, `lang="pt-BR"`, cores com `currentColor`. Sem JavaScript, sem fontes embutidas.
- Imagens: nenhuma na v1. O EPUB fica leve (alvo abaixo de 500 KB) e o download das 06:00 é rápido.

## Entrega

- **iPhone:** `docs/atalho-iphone.md` com o passo a passo exato de uma automação pessoal do Atalhos, "Hora do dia 06:00, executar imediatamente": baixar `ultima/atrito.epub` do repositório privado via API do GitHub com um token fine-grained **somente leitura, só desse repositório**, e salvar em `iCloud Drive/Atrito/atrito.epub`, substituindo o anterior. Explicar como abrir no Apple Books com o modo Rolagem.
- **Kindle (depois):** o mesmo download, por cron local do Kindle modificado.

## Critérios de aceite

1. `workflow_dispatch` gera a edição de hoje com os quatro blocos, commitada em `edicoes/` e em `ultima/`.
2. O bloco "Teu dia" bate com o Calendário do iPhone de hoje; o bloco do Radar bate com o arquivo do Radar POA.
3. Com a IA desligada (chave inválida), a edição sai mesmo assim, com os blocos 1 e 2 e as manchetes.
4. `epubcheck` passa; o EPUB abre no Apple Books em modo rolagem sem quebra entre blocos.
5. O cron das 05:30 roda sozinho no dia seguinte e o Atalhos das 06:00 deixa o arquivo no iPhone bloqueado.
6. Nenhum dado de calendário pessoal sai do repositório privado.
7. O código cabe num script pequeno e legível (referência: menos de 800 linhas, fora testes), com testes para deduplicação, pontuação, leitura do Radar e do iCalendar, e geração do EPUB.

## Fora de escopo da v1

Site, login, PWA, notificações, avaliações de artigos, painel de dólar e clima, Supabase. Avaliações podem voltar depois como um link no próprio EPUB.
