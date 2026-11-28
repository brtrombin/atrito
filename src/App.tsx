import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { ArrowUpRight, BookOpen, CalendarDays, KeyRound, LoaderCircle, MapPin, RotateCw, Star } from 'lucide-react';

type Story = {
  id: string;
  title: string;
  original_title?: string | null;
  canonical_url: string;
  source_name: string;
  section: 'news' | 'essay';
  summary: string;
  reading_minutes?: number | null;
  rating?: number | null;
  editorial_body?: string | null;
  image_url?: string | null;
  image_alt?: string | null;
  original_language?: string | null;
};

type CulturalEvent = {
  id: string;
  title: string;
  starts_on: string;
  ends_on?: string | null;
  starts_at?: string | null;
  venue: string;
  address?: string | null;
  category: string;
  price_text?: string | null;
  description: string;
  url: string;
  source_name: string;
  confidence: 'high' | 'medium' | 'unconfirmed';
  editorial_note?: string | null;
};

type PersonalEvent = {
  id: string;
  title: string;
  starts_at?: string | null;
  ends_at?: string | null;
  event_date: string;
  location?: string | null;
  notes?: string | null;
};

type DashboardMetrics = {
  weather: { temperature: number; low: number; high: number; rain: number; uv: number; code: number; updated_at: string } | null;
  dollar: { sell: number; reference_date: string } | null;
  ibovespa: { points: number; change: number; updated_at: string } | null;
};

type WorkflowRunInfo = { status: string; started_at?: string | null; finished_at?: string | null };

type Edition = {
  issue_date: string;
  published_at?: string | null;
  intro: string;
  status: string;
  articles: Story[];
  events?: CulturalEvent[];
  personal_events?: PersonalEvent[];
};

function dateLabel(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(value + (value.length === 10 ? 'T12:00:00' : '')));
}

function timeLabel(value?: string | null) {
  if (!value) return '';
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(value));
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [ratings, setRatings] = useState<Record<string, number | null>>({});
  const [ratingSaving, setRatingSaving] = useState<string | null>(null);
  const [savedStories, setSavedStories] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('atrito:saved-stories') ?? '{}') as Record<string, boolean>; } catch { return {}; }
  });
  const [speakingStory, setSpeakingStory] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setNotice('A conexão do Supabase ainda não chegou ao ambiente de desenvolvimento.');
      setLoading(false);
      return;
    }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setEdition(null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.access_token) return;
    let active = true;
    fetch('/api/v1/dashboard/metrics', {
      headers: { Authorization: 'Bearer ' + session.access_token },
      cache: 'no-store',
    }).then(async response => {
      if (!response.ok) throw new Error('metrics');
      return response.json() as Promise<DashboardMetrics>;
    }).then(data => { if (active) setMetrics(data); })
      .catch(() => { if (active) setMetrics(null); });
    return () => { active = false; };
  }, [session?.access_token]);

  useEffect(() => {
    if (!session?.access_token) return;
    let active = true;
    fetch('/api/v1/edition/latest', {
      headers: { Authorization: 'Bearer ' + session.access_token },
      cache: 'no-store',
    }).then(async response => {
      if (!response.ok) throw new Error('edition');
      return response.json() as Promise<{ edition: Edition | null; workflow?: WorkflowRunInfo | null }>;
    }).then(payload => {
      if (active) {
        setEdition(payload.edition);
        setRatings(Object.fromEntries((payload.edition?.articles ?? []).map(story => [story.id, story.rating ?? null])));
        if (payload.workflow?.status === 'running') setNotice('A nova edição está em apuração; a anterior continua aberta para leitura.');
        else if (!payload.edition) setNotice('A edição de hoje ainda não foi publicada. Use Atualizar para iniciar a apuração.');
      }
    }).catch(() => {
      if (active) setNotice('Não consegui carregar a edição. Tente atualizar em instantes.');
    });
    return () => { active = false; };
  }, [session?.access_token]);

  async function signInWithSharedPassword(event: FormEvent) {
    event.preventDefault();
    if (!password) return;
    setSending(true);
    setNotice('');
    try {
      const response = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        setNotice(response.status === 429
          ? 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.'
          : response.status === 401
            ? 'Senha incorreta. Confira e tente novamente.'
            : 'O acesso ainda não foi configurado. Tente novamente mais tarde.');
        return;
      }
      const payload = await response.json() as { access_token: string; refresh_token: string };
      const result = await supabase?.auth.setSession(payload);
      if (result?.error) throw result.error;
      setPassword('');
    } catch {
      setNotice('Não consegui validar a senha agora. Tente novamente em instantes.');
    } finally {
      setSending(false);
    }
  }

  async function rateStory(story: Story, rating: number) {
    if (!session?.access_token || ratingSaving) return;
    setRatingSaving(story.id);
    try {
      const response = await fetch('/api/v1/articles/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ url: story.canonical_url, rating }),
      });
      if (!response.ok) throw new Error('rating');
      setRatings(previous => ({ ...previous, [story.id]: rating }));
      setNotice('Avaliação salva.');
    } catch {
      setNotice('Não consegui salvar essa avaliação.');
    } finally {
      setRatingSaving(null);
    }
  }

  async function refreshEdition() {
    if (!session?.access_token || refreshing) return;
    const previousPublishedAt = edition?.published_at ?? null;
    const previousTimestamp = previousPublishedAt ? Date.parse(previousPublishedAt) : 0;
    setRefreshing(true);
    setNotice('Apurando notícias, cultura e ensaios para esta edição…');
    try {
      const response = await fetch('/api/v1/edition/refresh', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token },
      });
      if (response.status === 409) {
        setNotice('A apuração desta edição já está em andamento. Vou acompanhar a publicação.');
      } else if (!response.ok) {
        throw new Error('refresh');
      }

      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
      for (let attempt = 0; attempt < 60; attempt++) {
        await new Promise(resolve => window.setTimeout(resolve, 15000));
        const latest = await fetch('/api/v1/edition/latest', {
          headers: { Authorization: 'Bearer ' + session.access_token },
          cache: 'no-store',
        });
        if (!latest.ok) continue;
        const payload = await latest.json() as { edition: Edition | null; workflow?: WorkflowRunInfo | null };
        const publishedAt = payload.edition?.published_at ? Date.parse(payload.edition.published_at) : 0;
        const isFresh = previousTimestamp === 0 ? publishedAt > 0 : publishedAt > previousTimestamp;
        const isReady = payload.edition && ['published', 'partial'].includes(payload.edition.status);
        const runFinished = ['succeeded', 'partial'].includes(payload.workflow?.status ?? '');
        if (payload.workflow?.status === 'failed') {
          setNotice('A nova apuração falhou. A edição anterior continua disponível; tente atualizar mais tarde.');
          return;
        }
        if (payload.edition?.issue_date === today && isReady && runFinished && isFresh) {
          setEdition(payload.edition);
          setRatings(Object.fromEntries(payload.edition.articles.map(story => [story.id, story.rating ?? null])));
          setNotice('Nova edição apurada e publicada.');
          return;
        }
      }
      setNotice('A apuração ainda não terminou. A edição anterior continua disponível; tente novamente em alguns minutos.');
    } catch {
      setNotice('Não consegui iniciar a atualização agora. A edição anterior continua disponível.');
    } finally {
      setRefreshing(false);
    }
  }

  function toggleSaved(story: Story) {
    const next = { ...savedStories, [story.id]: !savedStories[story.id] };
    setSavedStories(next);
    localStorage.setItem('atrito:saved-stories', JSON.stringify(next));
    setNotice(next[story.id] ? 'Matéria guardada neste aparelho.' : 'Matéria removida dos guardados.');
  }

  function toggleSpeech(story: Story) {
    if (!('speechSynthesis' in window)) { setNotice('A leitura em voz alta não está disponível neste navegador.'); return; }
    if (speakingStory === story.id) {
      window.speechSynthesis.cancel();
      setSpeakingStory(null);
      return;
    }
    window.speechSynthesis.cancel();
    const text = story.editorial_body || story.summary;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = story.original_language && story.original_language.toLowerCase().startsWith('pt') ? 'pt-BR' : 'pt-BR';
    utterance.onend = () => setSpeakingStory(null);
    utterance.onerror = () => setSpeakingStory(null);
    setSpeakingStory(story.id);
    window.speechSynthesis.speak(utterance);
  }

  if (loading) {
    return <main className="shell"><div className="masthead"><span>ATRITO</span><span>REVISTA MATINAL</span></div><p className="status"><LoaderCircle size={16} /> Abrindo a edição</p></main>;
  }

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const culture = (edition?.events ?? []).filter(item => item.starts_on >= today);
  const personal = edition?.personal_events ?? [];

  return (
    <main className="shell">
      <header className="masthead">
        <a className="wordmark" href="/" aria-label="Atrito, início">ATRITO<span>•</span></a>
        <span className="edition-mark">JORNAL DE LEITURA · PORTO ALEGRE</span>
        <span className="date-mark">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date())}</span>{session && <button className="refresh-button" type="button" onClick={refreshEdition} disabled={refreshing}>{refreshing ? <LoaderCircle size={14} /> : <RotateCw size={14} />} {refreshing ? 'APURANDO' : 'ATUALIZAR'}</button>}
      </header>

      <section className="opening">
        <p className="kicker">EDIÇÃO DA MANHÃ <span>—</span> 07:00</p>
        {edition ? (
          <>
            <h1>ABERTURA</h1>
            <p className="intro">{edition.intro || 'A edição está sendo preparada a partir das fontes e preferências salvas.'}</p>
            <p className="edition-date">{edition.issue_date} <span>·</span> {edition.status}</p>
          </>
        ) : (
          <>
            <h1>Uma leitura<br /><em>com atrito.</em></h1>
            <p className="intro">Notícias, cultura e ensaios reunidos numa edição para ler sem pressa.</p>
            {!session && <form className="signin" onSubmit={signInWithSharedPassword}>
              <label htmlFor="password">Senha de acesso</label>
              <div className="signin-row"><KeyRound size={17} /><input id="password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Digite a senha compartilhada" required /><button type="submit" disabled={sending}>{sending ? 'Verificando…' : 'Entrar'}</button></div>
            </form>}
          </>
        )}
        {notice && <p className="notice" role="status">{notice}</p>}
      </section>

      {session && <section className="dashboard" aria-label="Painel do dia">
        {metrics?.weather && (metrics.weather.code >= 95 || (metrics.weather.rain >= 70 && metrics.weather.code >= 80)) &&
          <div className="weather-alert" role="status">ALERTA DE TEMPESTADE <span>·</span> Previsão de trovoadas em Porto Alegre; confira os avisos oficiais.</div>}
        <div className="dashboard-grid">
          <article className="metric-card weather-card">
            <p className="metric-label">PORTO ALEGRE · AGORA</p>
            {metrics?.weather ? <>
              <strong className="metric-main">{Math.round(metrics.weather.temperature)}°</strong>
              <p className="metric-detail">MÍN {Math.round(metrics.weather.low)}° <span>·</span> MÁX {Math.round(metrics.weather.high)}°</p>
              <p className="metric-detail">CHUVA {Math.round(metrics.weather.rain)}% HOJE</p>
            </> : <p className="metric-unavailable">Tempo indisponível</p>}
          </article>
          <article className="metric-card uv-card">
            <p className="metric-label">ÍNDICE UV</p>
            {metrics?.weather ? <><strong className="metric-main">{metrics.weather.uv.toFixed(0)}</strong><p className="metric-detail">{metrics.weather.uv >= 8 ? 'MUITO ALTO' : metrics.weather.uv >= 6 ? 'ALTO' : 'MODERADO'}</p></> : <p className="metric-unavailable">—</p>}
          </article>
          <article className="metric-card dollar-card">
            <p className="metric-label">DÓLAR · PTAX VENDA</p>
            {metrics?.dollar ? <><strong className="metric-main">R$ {metrics.dollar.sell.toFixed(2).replace('.', ',')}</strong><p className="metric-detail">BCB · {dateLabel(metrics.dollar.reference_date)}</p></> : <p className="metric-unavailable">Cotação indisponível</p>}
          </article>
          <article className="metric-card ibov-card">
            <p className="metric-label">IBOVESPA</p>
            {metrics?.ibovespa ? <><strong className="metric-main">{Math.round(metrics.ibovespa.points).toLocaleString('pt-BR')}</strong><p className="metric-detail">{metrics.ibovespa.change > 0 ? '+' : ''}{metrics.ibovespa.change.toFixed(2).replace('.', ',')}% · B3</p></> : <p className="metric-unavailable">Referência indisponível</p>}
          </article>
        </div>
      </section>}

      {edition && <section className="agenda-board" aria-label="Agenda pessoal e cultural">
        <div className="agenda-title"><CalendarDays size={19} /><h2>Hoje &amp; no radar</h2><span>AGENDA</span></div>
        <div className="agenda-columns">
          <section className="agenda-column personal-column">
            <p className="agenda-kicker">SUA AGENDA</p>
            {personal.length ? personal.slice(0, 5).map(item => (
              <article className="agenda-item personal-item" key={item.id}>
                <time>{dateLabel(item.event_date)}{timeLabel(item.starts_at) && ' · ' + timeLabel(item.starts_at)}</time>
                <h3>{item.title}</h3>
                {item.location && <p className="agenda-place"><MapPin size={13} /> {item.location}</p>}
              </article>
            )) : <p className="agenda-empty">Nenhum compromisso sincronizado para esta edição.</p>}
          </section>
          <section className="agenda-column culture-column">
            <p className="agenda-kicker">CULTURA POA · PRÓXIMOS DIAS</p>
            {culture.length ? culture.slice(0, 7).map(item => (
              <article className="agenda-item culture-item" key={item.id}>
                <time>{dateLabel(item.starts_on)}{timeLabel(item.starts_at) && ' · ' + timeLabel(item.starts_at)}</time>
                <h3><a href={item.url} target="_blank" rel="noreferrer">{item.title}<ArrowUpRight size={13} /></a></h3>
                <p className="agenda-place"><MapPin size={13} /> {item.venue}</p>
                <p className="agenda-description">{item.description}</p>
                <p className="agenda-price">{item.price_text || 'Preço a confirmar'}{item.confidence !== 'high' && ' · conferir detalhes'}</p>
              </article>
            )) : <p className="agenda-empty">Agenda cultural em atualização.</p>}
          </section>
        </div>
      </section>}

      {edition && <section className="articles" aria-label="Artigos da edição">
        <div className="section-heading"><BookOpen size={18} /><h2>Leitura de hoje</h2><span>{edition.articles.length} TEXTOS</span></div>
        {edition.articles.map((story, index) => <article className="story" key={story.id}>
          <div className="story-index">{String(index + 1).padStart(2, '0')}</div>
          <div className="story-content">
            <p className="story-meta">{story.section === 'essay' ? 'ENSAIO' : 'NOTÍCIA'} · {story.source_name}{story.reading_minutes ? ' · ' + story.reading_minutes + ' MIN' : ''}</p>
            <h3>{story.title}</h3>
            {story.original_title && <p className="original-title">{story.original_title}</p>}
            <p className="story-summary">{story.summary}</p>
            {story.image_url && <figure className="story-image"><img src={story.image_url} alt={story.image_alt || story.title} loading="lazy" /><figcaption>{story.image_alt || story.source_name}</figcaption></figure>}
            {story.editorial_body && <div className="story-body">{story.editorial_body.split(/\n\s*\n/).map((paragraph, part) => <p key={part}>{paragraph}</p>)}</div>}
            <div className="story-actions">
              <button type="button" onClick={() => toggleSaved(story)} aria-pressed={Boolean(savedStories[story.id])}>{savedStories[story.id] ? 'GUARDADA' : 'GUARDAR'}</button>
              <button type="button" onClick={() => toggleSpeech(story)} aria-pressed={speakingStory === story.id}>{speakingStory === story.id ? 'PARAR ÁUDIO' : 'OUVIR TEXTO'}</button>
              <a href={story.canonical_url} target="_blank" rel="noreferrer">ORIGINAL <ArrowUpRight size={13} /></a>
            </div>
            <div className="story-rating" role="group" aria-label={'Avaliar ' + story.title}>
              <span>SUA NOTA</span>
              <button type="button" className={ratings[story.id] === 0 ? 'selected' : ''} onClick={() => rateStory(story, 0)} aria-pressed={ratings[story.id] === 0} disabled={ratingSaving !== null}>0</button>
              {[1, 2, 3, 4, 5].map(value => (
                <button key={value} type="button" className={typeof ratings[story.id] === 'number' && ratings[story.id]! >= value ? 'selected' : ''} onClick={() => rateStory(story, value)} aria-label={value + ' estrelas'} aria-pressed={ratings[story.id] === value} disabled={ratingSaving !== null}>
                  <Star size={15} fill={typeof ratings[story.id] === 'number' && ratings[story.id]! >= value ? 'currentColor' : 'none'} />
                </button>
              ))}
              {ratingSaving === story.id && <span aria-live="polite">SALVANDO</span>}
            </div>
          </div>
        </article>)}
      </section>}

      <footer><span>ATRITO · REVISTA MATINAL</span><span>FEITO PARA LER COM ATENÇÃO</span></footer>
    </main>
  );
}
