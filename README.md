# Atrito

Revista matinal pessoal, em português brasileiro, que conecta jornalismo, cultura, pensamento, tecnologia e agenda cultural a um mapa editorial de interesses. O objetivo não é agregar notícias indiscriminadamente, mas produzir uma edição diária com curadoria, contexto, diversidade e fontes verificáveis.

- **Produção:** [AppDeploy](https://papel-pauta-48bjed.v2.appdeploy.ai/)
- **Repositório:** [brtrombin/atrito](https://github.com/brtrombin/atrito)
- **Horário editorial:** diariamente às 07:00, fuso `America/Sao_Paulo`
- **Idioma:** português brasileiro

## Princípios do produto

1. Ser uma revista pessoal, não um feed genérico.
2. Priorizar relevância para o mapa de interesses sem criar cotas artificiais nem bolhas temáticas.
3. Distinguir fatos, evidências e interpretação editorial.
4. Dar contexto, explicar por que um assunto importa e evitar títulos caça-cliques.
5. Não inventar fatos, datas, horários, preços, locais, eventos ou disponibilidade.
6. Preservar a edição válida anterior quando uma nova edição falhar ou estiver incompleta.
7. Manter agenda pessoal privada e separada da agenda cultural pública.

## Estrutura editorial

A edição deve organizar o conteúdo nestas áreas:

- **Rio Grande do Sul:** política, sociedade, economia, cultura e acontecimentos relevantes do estado, com atenção especial a Porto Alegre.
- **Brasil:** política, economia, sociedade, ciência e cultura brasileiras.
- **Mundo:** geopolítica, economia, ciência, tecnologia e cultura internacional. A América Latina faz parte desta seção, não é uma seção de primeiro nível separada.
- **Ensaios:** textos de análise, crítica, pensamento, história, filosofia e interpretação.
- **Artigos & vídeos:** descobertas relevantes de artigos e vídeos publicados recentemente por veículos, autores e criadores acompanhados.

Cada seção possui uma apresentação editorial própria, construída a partir dos itens efetivamente selecionados. Se não houver conteúdo relevante em uma seção, não preencher com texto genérico.

### Abertura e editoriais

- A abertura da edição deve ter aproximadamente 70–100 palavras.
- Cada seção deve ter um editorial de aproximadamente 30–50 palavras.
- Os textos precisam interpretar o conjunto da edição, estabelecer conexões e apontar tensões ou implicações.
- Não devem ser listas de manchetes, introduções genéricas ou conteúdo inventado.
- A abertura e os editoriais devem ser gerados somente depois da seleção dos itens.

### Resumos e títulos

- Notícias: 90–140 palavras, em dois parágrafos curtos.
- Ensaios: 20–100 palavras, conforme a densidade do texto.
- Artigos e vídeos: 30–120 palavras, incluindo o motivo editorial da recomendação.
- Conteúdo com paywall: resumo curto e aviso explícito de acesso restrito.
- Traduzir títulos estrangeiros para português brasileiro, sem depender de um alternador para exibir o original.
- Resumos devem representar fielmente a fonte, sem reproduzir matérias integralmente.

## Mapa de interesses

O mapa de interesses orienta a seleção e deve continuar editável sem exigir mudanças no código sempre que houver uma solução simples e segura.

### Eixos centrais

- Fotografia analógica e digital, câmeras, filme 35mm, digitalização, laboratório, preservação e história da fotografia.
- Pensamento, política, marxismo, história, geopolítica, economia política e crítica social.
- Design, arquitetura, objetos, moda, produção independente, artes visuais e processos criativos.
- Escrita, filosofia, psicanálise, pensamento crítico, humor e ensaios em vídeo.
- Tecnologia, inteligência artificial, software, tendências, ferramentas e cultura digital.
- Corpo, saúde cotidiana, treinamento de força, nutrição e autocuidado.
- Música, teoria musical, vinil, hi-fi, bateria, lançamentos e música independente.
- Cinema, audiovisual, séries, jogos, gastronomia e cultura.

### Interesses complementares

Ciência, arqueologia, história, impressão 3D, cultura maker, café especial, cinema e fotografia experimental, automóveis, Japão, França, viagens, xadrez, ceticismo, quadrinhos, skincare, gestão de produto, restauração, cerâmica, ilustração, papelaria, instrumentos, teclados, finanças pessoais, direitos do consumidor, meio ambiente, economia criativa e newsletters.

Interesses ocasionais podem entrar quando houver novidade ou relevância real, sem dominar a edição.

### Criadores, veículos, espaços e marcas

A curadoria deve acompanhar, entre outros, João Carvalho, Ian Neves, Jones Manoel, História Pública, ICL Notícias, Tese Onze, Pirulla, Arthur Miller, FalaLu!, Arthur Petry, Leandra Poloni, Tom Calton, Japan Camera Hunter, Sean Tucker, James Popsys, Nerdwriter1, Wisecrack, Veritasium, Kurzgesagt, LEMMiNO, Technology Connections, Jeff Nippard, KEXP, Tiny Desk, Adam Neely, Drumeo, James Hoffmann e Kenji López-Alt.

Fontes e veículos relevantes incluem Matinal, Sul21, Brasil de Fato RS, Nonada, Agência Brasil, Intercept, BBC, The Guardian, 35mmc, PetaPixel, Dezeen, Quanta Magazine e The Pragmatic Engineer, além das fontes RSS já configuradas no projeto.

A agenda cultural de Porto Alegre e do Rio Grande do Sul deve observar espaços como Casa de Cultura Mario Quintana, Cinemateca Capitólio, Fundação Iberê Camargo, Instituto Ling, MARGS, MAC RS, Goethe-Institut, Fundação Ecarta, Espaço 373, Ocre Galeria, Galpão Floresta, Grão Oficina Analógica e Digital, Rádio Agulha, Sgt. Peppers e Ocidente.

Marcas e projetos independentes de interesse incluem Casa Musgo, Marges, Viga Shoes e Carnan.

Essa relação é uma referência editorial, não uma lista fechada nem uma obrigação de incluir todos os nomes em cada edição. A seleção deve considerar atualidade, qualidade da fonte, relevância, diversidade e feedback de leitura.

## Notícias, RSS e descoberta

- Coletar os feeds e fontes configurados no projeto.
- Priorizar notícias publicadas nas últimas 48 horas.
- Ensaios podem considerar janela de 72 horas, com fallback limitado quando necessário e devidamente identificado.
- Artigos e vídeos recomendados devem ter publicação verificável nos últimos 7 dias, preferencialmente nas últimas 72 horas.
- Usar links diretos para o artigo ou vídeo, nunca páginas iniciais, páginas de busca, playlists ou links genéricos.
- Para vídeos do YouTube, preferir a URL direta do vídeo, não Shorts ou playlists.
- Deduplicar por URL canônica e conteúdo entre notícias, ensaios, descobertas e arquivo.
- Identificar corretamente os tipos: notícia, ensaio, artigo recomendado e vídeo.
- Exibir fonte, data, região e link de origem.
- Evitar repetição de pautas, cobertura rotineira de crimes e seleção guiada apenas por popularidade.
- A busca complementar deve respeitar o mapa editorial e não enviar dados pessoais ou privados a serviços externos.

## Agenda cultural e agenda pessoal

### Agenda cultural pública

- Priorizar páginas oficiais de organizadores, espaços culturais e instituições.
- Cobrir hoje e os próximos sete dias, com guia de fim de semana quando pertinente.
- Cada evento precisa de data, local, fonte e URL verificáveis.
- Não apresentar eventos antigos como futuros nem inferir horário a partir do horário de funcionamento do espaço.
- Se não houver evidência suficiente, não publicar o evento como confirmado.

### Agenda pessoal privada

- Deve ser dinâmica, autenticada e protegida por autorização.
- Deve permanecer separada da agenda cultural pública.
- Nunca incluir compromissos, notas ou informações pessoais no RSS, em páginas públicas, em buscas ou em logs.
- Remover referências fixas de datas e compromissos do código, usando a fonte autorizada e atualizada.

## Painel diário

Quando houver dados disponíveis, apresentar indicadores úteis como dólar, Ibovespa, clima e índice UV, com fonte e horário de referência. Falhas de uma integração devem produzir um estado indisponível claro, sem impedir a leitura da edição.

## Experiência de leitura

- Interface mobile-first, rápida e legível.
- Seções fáceis de acessar.
- Possibilidade de guardar artigos, marcar leitura e avaliar relevância.
- Arquivo local de edições e artigos guardados, com tratamento de falhas de armazenamento.
- Feed RSS público sem qualquer dado pessoal.
- PWA funcional, com ícones e manifest coerentes.
- Navegação por teclado, foco visível, fechamento previsível de modais e alvos de toque adequados.
- Datas exibidas com base na data editorial da edição, não em timestamps de atualização incidental.

## Atualização automática e confiabilidade

- Gerar a edição diariamente às 07:00 em `America/Sao_Paulo`, pelo cron oficial do AppDeploy.
- Não exigir atualização manual do leitor.
- Garantir idempotência por data e evitar execuções concorrentes.
- Validar conteúdo, links, datas, editoriais, duplicidade e privacidade antes de publicar.
- Não substituir uma edição válida por uma edição incompleta.
- Registrar falhas reais e não reportar sucesso quando a geração falhar.
- Aplicar retries com limites, intervalos e controle de custo.
- Se uma fonte falhar, preservar as demais fontes e sinalizar limitações quando necessário.
- Não gerar uma segunda edição se a edição atual já estiver completa e válida.

## Arquitetura e operação

**AppDeploy é a plataforma oficial, o ambiente de produção e a fonte de verdade do Atrito.** O snapshot publicado no AppDeploy prevalece sobre cópias locais, branches e implementações antigas.

| Camada | Responsabilidade |
| --- | --- |
| Aplicação | React + Vite, em versões compatíveis com AppDeploy |
| Frontend | Interface editorial, leitura, agenda, preferências e interações |
| Backend/API | Autenticação, autorização, edição, feedback, indicadores, geração e RSS |
| Persistência | Edições, histórico e preferências com controle de acesso |
| Segredos | Secrets do AppDeploy, somente no backend |
| IA e pesquisa | Integrações disponíveis no AppDeploy, usadas com parcimônia |
| Agendamento | Cron nativo do AppDeploy |
| Publicação | Deployment e recursos nativos do AppDeploy |

Não iniciar migração para Vercel, Supabase ou outra plataforma, nem criar frontend, backend, banco ou scheduler paralelo, salvo solicitação explícita do usuário. Aproveitar práticas úteis de engenharia de outros ambientes sem copiar infraestrutura incompatível.

### Padrões de engenharia

- Parsing, normalização, canonicalização, validação e deduplicação determinísticos antes de IA.
- Tipos e contratos explícitos para entidades e APIs.
- Separação clara entre dados, regras editoriais, integrações e apresentação.
- Preferências e fontes centralizadas, sem configurações divergentes.
- Cache, timeout, limites e retries para integrações externas.
- Segredos apenas no backend.
- Erros e estados vazios visíveis.
- Mudanças pequenas, reversíveis e testáveis.
- Backup e validação antes de alterações destrutivas.
- Não declarar um problema resolvido sem validação.

## Critérios de aceite da edição

Uma edição está pronta para publicação quando:

- A abertura e os editoriais refletem o conteúdo real da edição.
- As seções estão corretas e não contêm preenchimento genérico.
- Cada item tem fonte, data e link verificáveis.
- Títulos e resumos estão em português brasileiro e fiéis às fontes.
- Não há duplicatas relevantes nem itens fora da janela temporal sem justificativa.
- Recomendações de artigos e vídeos têm links diretos e data recente confirmada.
- Eventos culturais têm evidência oficial, data e local.
- A agenda pessoal continua privada.
- O RSS não contém dados privados.
- A validação não encontrou erros que comprometam a edição.

## Pendências técnicas já identificadas

As revisões anteriores registraram pontos a verificar e corrigir, sem presumir que já estejam resolvidos:

- Falhas de geração e timeout do cron matinal, incluindo reporte incorreto de sucesso em algumas falhas.
- Dependência da disponibilidade e da cota de IA/pesquisa complementar.
- Referência fixa de data na agenda pessoal.
- Tratamento de falhas de `localStorage`.
- Data da edição versus data de atualização.
- Teclado, foco e fechamento do modal de leitura.
- Estado real do botão de guardar artigo.
- Ícone/favicon e configuração PWA.
- Verificação sistemática das descobertas e da agenda cultural.

## Ordem de trabalho recomendada

1. **Confiabilidade:** corrigir timeout, falhas de geração, idempotência e sinalização real de erro.
2. **Qualidade editorial:** validar abertura, editoriais, resumos, atualidade e deduplicação.
3. **Descoberta:** melhorar cobertura de criadores, artigos e vídeos sem perder relevância.
4. **Agenda:** automatizar a verificação de eventos e eliminar dados pessoais fixos no código.
5. **Leitura:** corrigir datas, armazenamento, modal, acessibilidade e PWA.
6. **Manutenção:** centralizar configurações e documentar contratos, testes e operação.

## Desenvolvimento e validação

Consulte as instruções permanentes em [AGENTS.md](AGENTS.md), a decisão arquitetural em [docs/ARCHITECTURE_TARGET.md](docs/ARCHITECTURE_TARGET.md) e o registro de pendências em [docs/MIGRATION_STATUS.md](docs/MIGRATION_STATUS.md).

Toda mudança deve inspecionar o snapshot atual do AppDeploy, identificar os fluxos afetados, fazer a menor alteração segura e validar build, QA e logs conforme o escopo. Não executar uma geração real de edição apenas como teste sem autorização explícita.

---

**Definição do produto:** o Atrito deve entregar, toda manhã, uma revista pessoal relevante, contextualizada e verificável, com curadoria cultural e jornalística, sem depender de intervenção manual do leitor e sem sacrificar privacidade ou confiabilidade.
