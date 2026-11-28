import type { ApiRequest, ApiResponse } from '../../../server/supabase.js';
import { authenticatedUser } from '../../../server/auth.js';

const IBOV_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/%5EBVSP?range=5d&interval=1d';

function partsInSaoPaulo(date: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', month: '2-digit', day: '2-digit', year: 'numeric',
  }).formatToParts(date);
  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}

async function fetchJson(url: string) {
  const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('upstream');
  return response.json() as Promise<Record<string, unknown>>;
}

async function getDollar() {
  const now = new Date();
  const today = partsInSaoPaulo(now);
  const start = new Date(now.getTime() - 5 * 86400000);
  const from = partsInSaoPaulo(start);
  const endDate = `${today.month}-${today.day}-${today.year}`;
  const startDate = `${from.month}-${from.day}-${from.year}`;
  const url = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?@dataInicial=' + encodeURIComponent("'" + startDate + "'") + '&@dataFinalCotacao=' + encodeURIComponent("'" + endDate + "'") + '&$format=json';
  const payload = await fetchJson(url);
  const values = Array.isArray(payload.value) ? payload.value as Array<Record<string, unknown>> : [];
  const latest = values.sort((a,b) => String(b.dataHoraCotacao).localeCompare(String(a.dataHoraCotacao)))[0];
  if (!latest) return null;
  return { sell: Number(latest.cotacaoVenda), reference_date: String(latest.dataHoraCotacao).slice(0,10) };
}

async function getIbovespa() {
  const response = await fetch(IBOV_URL, { headers: { accept: 'application/json', 'user-agent': 'Atrito/1.0 (personal reading dashboard)' }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('upstream');
  const payload = await response.json() as { chart?: { result?: Array<{ meta?: Record<string, unknown> }> } };
  const meta = payload.chart?.result?.[0]?.meta;
  const points = Number(meta?.regularMarketPrice);
  const previousClose = Number(meta?.chartPreviousClose ?? meta?.previousClose);
  if (!Number.isFinite(points) || !Number.isFinite(previousClose) || previousClose === 0) return null;
  return { points, change: ((points - previousClose) / previousClose) * 100, updated_at: new Date().toISOString() };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('cache-control', 'private, no-store');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET');
    return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  }
  const user = await authenticatedUser(req, res);
  if (!user) return;

  const today = partsInSaoPaulo(new Date());
  const date = `${today.year}-${today.month}-${today.day}`;
  const weatherUrl = 'https://api.open-meteo.com/v1/forecast?latitude=-30.0346&longitude=-51.2177&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max&timezone=America%2FSao_Paulo&forecast_days=1';
  const [weatherResult, dollarResult, ibovResult] = await Promise.allSettled([
    fetchJson(weatherUrl),
    getDollar(),
    getIbovespa(),
  ]);
  const rawWeather = weatherResult.status === 'fulfilled' ? weatherResult.value : null;
  const current = rawWeather?.current as Record<string, unknown> | undefined;
  const daily = rawWeather?.daily as Record<string, unknown> | undefined;
  const weather = current && daily ? {
    temperature: Number(current.temperature_2m),
    low: Number((daily.temperature_2m_min as unknown[] | undefined)?.[0]),
    high: Number((daily.temperature_2m_max as unknown[] | undefined)?.[0]),
    rain: Number((daily.precipitation_probability_max as unknown[] | undefined)?.[0]),
    uv: Number((daily.uv_index_max as unknown[] | undefined)?.[0]),
    code: Number(current.weather_code),
    updated_at: new Date().toISOString(),
  } : null;

  res.statusCode = 200;
  return res.end(JSON.stringify({
    date,
    weather,
    dollar: dollarResult.status === 'fulfilled' ? dollarResult.value : null,
    ibovespa: ibovResult.status === 'fulfilled' ? ibovResult.value : null,
    sources: { weather: 'https://open-meteo.com/', dollar: 'https://www.bcb.gov.br/estabilidadefinanceira/historicocotacoes', ibovespa: 'https://finance.yahoo.com/quote/%5EBVSP/' },
  }));
}
