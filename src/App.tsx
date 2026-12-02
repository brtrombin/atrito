import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { offlineLibrary } from './lib/offline';
import { ArrowUpRight, BookOpen, CalendarDays, KeyRound, LoaderCircle, MapPin, RotateCw, Star } from 'lucide-react';

type Story = {
  id: string;
  title: string;
  original_title?: string | null;
  canonical_url: string;
  source_name: string;
  section: 'news' | 'essay';
  summary: string;
  reading_summary?: string | null;
  reading_minutes?: number | null;
  rating?: number | null;
  saved?: boolean;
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

function readingSummary(story: Story) {
  if (story.reading_summary?.trim()) return story.reading_summary.trim();
  if (!story.editorial_body?.trim()) return story.summary;

  // Older editions only stored a short deck. Build a useful local fallback
  // from the article body until the next generated edition has an authored summary.
  const paragraphs = story.editorial_body.split(/\n\s*\n/).map(value => value.trim()).filter(Boolean);
  const sentences = paragraphs.flatMap(paragraph => paragraph.match(/[^.!?]+[.!?]+(?:[”’\"])?|[^.!?]+$/g) || [paragraph]);
  const selected: string[] = [];
  let words = 0;
  for (const sentence of sentences) {
    const clean = sentence.trim();
    const count = clean.split(/\s+/).filter(Boolean).length;
    if (!clean || (words >= 480 && selected.length > 0)) break;
    selected.push(clean);
    words += count;
  }
  return selected.join(' ');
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
  const [savedStories, setSavedStories] = useState<Record<string, boolean>>({});
  const [savedArticles, setSavedArticles] = useState<Story[]>([]);
  const [activeShelf, setActiveShelf] = useState<'edition' | 'saved'>('edition');
  const [openSummaryId, setOpenSummaryId] = useState<string | null>(null);
  const [openFullTextId, setOpenFullTextId] = useState<string | null>(null);
  const [speakingStory, setSpeakingStory] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshDialogOpen, setRefreshDialogOpen] = useState(false);
  const [refreshPassword, setRefreshPassword] = useState('');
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
    let active = true;
    void offlineLibrary.getMetrics<DashboardMetrics>().then(value => { if (active && value) setMetrics(value); });
    if (!session?.access_token) return () => { active = false; };
    fetch('/api/v1/dashboard/metrics', {
      headers: { Authorization: 'Bearer ' + session.access_token },
      cache: 'no-store',
    }).then(async response => {
      if (!response.ok) throw new Error('metrics');
      return response.json() as Promise<DashboardMetrics>;
    }).then(data => { if (active) { setMetrics(data); void offlineLibrary.saveMetrics(data); } })
      .catch(() => { /* Keep the last downloaded dashboard for offline reading. */ });
    return () => { active = false; };
  }, [session?.access_token]);

  useEffect(() => {
    let active = true;
    void offlineLibrary.getSaved<Story>().then(articles => {
      if (!active) return;
      setSavedArticles(articles);
      setSavedStories(Object.fromEntries(articles.map(story => [story.id, true])));
      setRatings(previous => ({ ...previous, ...Object.fromEntries(articles.map(story => [story.id, story.rating ?? null])) }));
    });
    return () => { active = false; };
  }, [session?.access_token]);

  useEffect(() => {
    let active = true;
    void offlineLibrary.getEdition<Edition>().then(value => {
      if (active && value) {
        setEdition(value);
        setRatings(Object.fromEntries((value.articles ?? []).map(story => [story.id, story.rating ?? null])));
      }
    });
    if (!session?.access_token) return () => { active = false; };
    fetch('/api/v1/edition/latest', {
      headers: { Authorization: 'Bearer ' + session.access_token },
      cache: 'no-store',
    }).then(async response => {
      if (!response.ok) throw new Error('edition');
      return response.json() as Promise<{ edition: Edition | null; workflow?: WorkflowRunInfo | null }>;
    }).then(payload => {
      if (active) {
        if (payload.edition) {
          setEdition(payload.edition);
          setRatings(Object.fromEntries(payload.edition.articles.map(story => [story.id, story.rating ?? null])));
          void offlineLibrary.saveEdition(payload.edition);
        }
        if (payload.workflow?.status === 'running') setNotice('A nova edição está em apuração; a anterior continua aberta para leitura.');
        else if (!payload.edition) setNotice('A edição de hoje ainda não foi publicada. Use Atualizar para iniciar a apuração.');
      }
    }).catch(() => {
      if (active) setNotice(navigator.onLine
        ? 'Não consegui carregar a edição. Tente atualizar em instantes.'
        : 'Sem conexão. Mostrando a edição salva neste aparelho.');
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

  async function refreshEdition(event: FormEvent) {
    event.preventDefault();
    if (!session?.access_token || refreshing || !refreshPassword) return;
    const previousPublishedAt = edition?.published_at ?? null;
    const previousTimestamp = previousPublishedAt ? Date.parse(previousPublishedAt) : 0;
    setRefreshing(true);
    setNotice('Apurando notícias, cultura e ensaios para esta edição…');
    try {
      const response = await fetch('/api/v1/edition/refresh', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token, 'content-type': 'application/json' },
        body: JSON.stringify({ password: refreshPassword }),
      });
      if (response.status === 401) {
        setNotice('Senha incorreta. A edição atual continua disponível.');
        return;
      }
      if (response.status === 409) {
        setNotice('A apuração desta edição já está em andamento. Vou acompanhar a publicação.');
      } else if (!response.ok) {
        throw new Error('refresh');
      }
      setRefreshDialogOpen(false);
      setRefreshPassword('');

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
          void offlineLibrary.saveEdition(payload.edition);
          setNotice('Nova edição apurada e publicada.');
          return;
        }
      }
      setNotice('A apuração ainda não terminou. A edição anterior continua disponível; tente novamente em alguns minutos.');
    } catch {
      setNotice('Não consegui iniciar a atualização agora. A edição anterior continua disponível.');
      } finally {
      setRefreshPassword('');
      setRefreshing(false);
    }
  }

  async function toggleSaved(story: Story) {
    const saved = !savedStories[story.id];
    try {
      if (saved) await offlineLibrary.saveArticle(story);
      else await offlineLibrary.removeArticle(story.id);
      setSavedStories(previous => ({ ...previous, [story.id]: saved }));
      setSavedArticles(previous => saved
        ? [story, ...previous.filter(item => item.id !== story.id)]
        : previous.filter(item => item.id !== story.id));
      setNotice(saved ? 'Matéria baixada para este aparelho.' : 'Matéria removida dos guardados.');
    } catch {
      setNotice('Não consegui guardar esta matéria no aparelho.');
    }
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
  const visibleStories = activeShelf === 'saved' ? savedArticles : edition?.articles ?? [];

  return (
    <main className="shell">
      <header className="masthead">
        <a className="wordmark" href="/" aria-label="Atrito, início">ATRITO<span>•</span></a>
        <span className="edition-mark">JORNAL DE LEITURA · PORTO ALEGRE</span>
        <span className="date-mark">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date())}</span>{session && <div className="masthead-actions"><button className="shelf-toggle" type="button" aria-pressed={activeShelf === 'edition'} onClick={() => setActiveShelf('edition')}>EDIÇÃO</button><button className="shelf-toggle" type="button" aria-pressed={activeShelf === 'saved'} onClick={() => setActiveShelf('saved')}>GUARDADOS {savedArticles.length > 0 && <span>{savedArticles.length}</span>}</button><button className="refresh-button" type="button" onClick={() => { setNotice(''); setRefreshDialogOpen(true); }} disabled={refreshing}>{refreshing ? <LoaderCircle size={14} /> : <RotateCw size={14} />} {refreshing ? 'APURANDO' : 'ATUALIZAR'}</button></div>}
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
        <div className="agenda-title"><CalendarDays size={19} /><h2>Hoje &amp; no radar</h2><a className="agenda-subscribe" href="https://raw.githubusercontent.com/brtrombin/atrito/radar-calendario/radar-poa.ics" target="_blank" rel="noreferrer">ASSINAR CALENDÁRIO <ArrowUpRight size={12} /></a></div>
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

      {session && <section className="articles" aria-label={activeShelf === 'saved' ? 'Artigos guardados' : 'Artigos da edição'}>
        <div className="section-heading"><BookOpen size={18} /><h2>{activeShelf === 'saved' ? 'Sua biblioteca' : 'Leitura de hoje'}</h2><span>{visibleStories.length} TEXTOS</span></div>
        {activeShelf === 'saved' && visibleStories.length === 0 && <p className="agenda-empty">As matérias que você guardar aparecem aqui para voltar a elas depois.</p>}
        {visibleStories.map((story, index) => {
          const summary = readingSummary(story);
          const minutes = Math.min(3, Math.max(1, Math.ceil(summary.split(/\s+/).filter(Boolean).length / 220)));
          return <article className="story" key={story.id}>
          <div className="story-index">{String(index + 1).padStart(2, '0')}</div>
          <div className="story-content">
            <p className="story-meta">{story.section === 'essay' ? 'ENSAIO' : 'NOTÍCIA'} · {story.source_name}{story.reading_minutes ? ' · ' + story.reading_minutes + ' MIN' : ''}</p>
            <h3>{story.title}</h3>
            {story.original_title && <p className="original-title">{story.original_title}</p>}
            <p className="story-summary">{story.summary}</p>
            {story.image_url && <figure className="story-image"><img src={story.image_url} alt={story.image_alt || story.title} loading="lazy" /><figcaption>{story.image_alt || story.source_name}</figcaption></figure>}
            <div className="story-actions">
              <a href={story.canonical_url} target="_blank" rel="noreferrer">ABRIR ORIGINAL <ArrowUpRight size={13} /></a>
              <button type="button" aria-expanded={openSummaryId === story.id} onClick={() => setOpenSummaryId(openSummaryId === story.id ? null : story.id)}>{openSummaryId === story.id ? 'FECHAR RESUMO' : 'LER RESUMO · ATÉ 3 MIN'}</button>
            </div>
            {openSummaryId === story.id && <div className="reading-panel">
              <p className="story-meta">RESUMO · ATÉ {minutes} MIN DE LEITURA{!story.reading_summary && story.editorial_body ? ' · EXTRAÍDO DA MATÉRIA' : ''}</p>
              <div className="story-body">{summary.split(/\n\s*\n/).map((paragraph, part) => <p key={part}>{paragraph}</p>)}</div>
              {story.editorial_body && <button className="full-text-toggle" type="button" aria-expanded={openFullTextId === story.id} onClick={() => setOpenFullTextId(openFullTextId === story.id ? null : story.id)}>{openFullTextId === story.id ? 'FECHAR MATÉRIA COMPLETA' : 'LER MATÉRIA COMPLETA'}</button>}
              {openFullTextId === story.id && story.editorial_body && <div className="story-body full-story-body">{story.editorial_body.split(/\n\s*\n/).map((paragraph, part) => <p key={part}>{paragraph}</p>)}</div>}
              <div className="story-actions detail-actions">
                <button type="button" onClick={() => void toggleSaved(story)} aria-pressed={Boolean(savedStories[story.id])}>{savedStories[story.id] ? 'GUARDADA' : 'GUARDAR'}</button>
                <button type="button" onClick={() => toggleSpeech(story)} aria-pressed={speakingStory === story.id}>{speakingStory === story.id ? 'PARAR ÁUDIO' : 'OUVIR MATÉRIA COMPLETA'}</button>
              </div>
            </div>}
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
          </article>;
        })}
      </section>}

      {refreshDialogOpen && <div className="refresh-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !refreshing) setRefreshDialogOpen(false); }}>
        <form className="refresh-dialog" role="dialog" aria-modal="true" aria-labelledby="refresh-dialog-title" onSubmit={refreshEdition}>
          <p className="metric-label">NOVA APURAÇÃO</p>
          <h2 id="refresh-dialog-title">Gerar outra edição?</h2>
          <p>A edição automática sai uma vez por dia. Para iniciar uma nova pesquisa agora, confirme com a senha de acesso.</p>
          <label htmlFor="refresh-password">Senha</label>
          <input id="refresh-password" type="password" autoComplete="current-password" value={refreshPassword} onChange={event => setRefreshPassword(event.target.value)} autoFocus required />
          <div className="refresh-dialog-actions">
            <button type="button" onClick={() => { setRefreshDialogOpen(false); setRefreshPassword(''); }} disabled={refreshing}>CANCELAR</button>
            <button type="submit" disabled={refreshing || !refreshPassword}>{refreshing ? 'APURANDO…' : 'GERAR EDIÇÃO'}</button>
          </div>
        </form>
      </div>}

      <footer><span>ATRITO · REVISTA MATINAL</span><span>FEITO PARA LER COM ATENÇÃO</span></footer>
    </main>
  );
}
