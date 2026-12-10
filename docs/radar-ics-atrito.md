# Atualização local do calendário Radar

Use Python 3.9 ou mais recente com a base de fusos do sistema disponível para
`zoneinfo`. O utilitário usa a biblioteca padrão e roda sem rede. Aponte a saída
para um arquivo distinto das entradas.

```sh
python3 scripts/radar_ics.py --base radar-poa.ics --events /tmp/radar-events.json --as-of 2026-12-09 --out /tmp/radar-preview.ics
python3 -B -m unittest discover -s scripts -p 'test_radar_ics.py' -v
```

## JSON de entrada

Forneça um array UTF-8 de eventos já verificados, com título, local, descrição
e link próprios para divulgação pública.

```json
[
  {
    "key": "mostra-travessias-sessao-de-abertura",
    "title": "Mostra Travessias, sessão de abertura",
    "date": "2026-12-10",
    "start": "19:30",
    "end": "21:00",
    "location": "Centro Cultural",
    "url": "https://example.org/agenda/mostra-travessias",
    "description": "Sessão de abertura com entrada franca."
  }
]
```

O exemplo é fictício. Substitua os dados pelo evento verificado e pela URL
pública da fonte.

| Campo | Regra |
| --- | --- |
| `key` | Obrigatório. Slug público, único e estável, com até 128 caracteres, usando letras ASCII minúsculas, dígitos e hífens entre segmentos. Mantenha a mesma chave ao reagendar. |
| `title`, `location` | Obrigatórios. Texto público de uma linha. |
| `description` | Obrigatório. Texto público de uma linha com até 500 caracteres. |
| `url` | Obrigatório. URL HTTP(S) plausivelmente pública, sem credenciais ou parâmetros que aparentem conter segredos. A validação é local e sintática. |
| `date` | Obrigatório. Data inicial em `YYYY-MM-DD`. |
| `start` | Hora inicial local em `HH:MM`. Omita para evento de dia inteiro. |
| `end` | Hora final confirmada em `HH:MM`, para evento com hora. |
| `end_date` | Data final confirmada em `YYYY-MM-DD`. Use com `end` quando o evento com hora terminar em outro dia. Para dia inteiro, use apenas `end_date` e informe a data exclusiva, por exemplo o dia seguinte ao último dia da programação. |
| `uid` | Opcional. UID literal já existente no calendário base para identificar uma atualização. |

Omita os campos de fim quando o término estiver em aberto. A data inicial
seleciona os eventos de `--as-of` até seis dias depois, incluindo as duas pontas.
Horários do JSON usam `America/Sao_Paulo`. Eventos já presentes fora da janela
permanecem no calendário. Campos desconhecidos, valores nulos e quebras de
linha são rejeitados. A revisão prévia do conteúdo é necessária para assegurar
que informações pessoais ou privadas fiquem fora do JSON.

## Atualizações e saída

- A correspondência usa o UID explícito, a chave registrada ou título normalizado,
  data e início. A normalização ignora diferenças de caixa, espaçamento e formas
  Unicode equivalentes por NFKC. Correspondências conflitantes e entradas
  concorrendo pelo mesmo evento interrompem a execução.
- Novos UIDs derivam da chave. Ao associar uma chave a um evento legado, o
  utilitário mantém o UID e registra `X-RADAR-KEY` para reagendamentos futuros.
  Use a saída anterior como base da próxima rodada para manter essa associação.
- Uma atualização incrementa `SEQUENCE` e atualiza `DTSTAMP`. A saída mantém
  os demais eventos e os metadados do calendário, inclusive o `VTIMEZONE` da
  base. Em uma execução sem mudanças, a saída é uma cópia byte a byte.
  Em uma execução com mudanças, a saída usa CRLF e as linhas geradas são dobradas
  no limite de 75 octetos, respeitando os caracteres UTF-8.
- O utilitário valida os UIDs, os eventos preservados e os metadados antes de
  trocar a saída atomicamente. Em caso de erro, retorna um código diferente de
  zero e preserva os arquivos existentes.
