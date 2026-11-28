import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowUpRight, BookOpen, KeyRound, LoaderCircle, Star } from 'lucide-react';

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
};

type Edition = {
  issue_date: string;
  intro: string;
  status: string;
  articles: Story[];
};

export default function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [ratings, setRatings] = useState<Record<string, number | null>>({});
  const [ratingSaving, setRatingSaving] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/auth/session', { cache: 'no-store' })
      .then(response => response.ok ? response.json() as Promise<{ authenticated: boolean }> : Promise.reject())
      .then(payload => { if (active) setAuthenticated(payload.authenticated === true); })
      .catch(() => { if (active) setNotice('Não consegui verificar seu acesso. Tente recarregar a página.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    fetch('/api/v1/edition/latest', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error('edition');
      return response.json() as Promise<{ edition: Edition | null }>;
    }).then(payload => {
      if (active) {
        setEdition(payload.edition);
        setRatings(Object.fromEntries((payload.edition?.articles ?? []).map(story => [story.id, story.rating ?? null])));
      }
    }).catch(() => {
      if (active) setNotice('A edição ainda não foi importada para o novo banco.');
    });
    return () => { active = false; };
  }, [authenticated]);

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
      setAuthenticated(true);
      setPassword('');
    } catch {
      setNotice('Não consegui validar a senha agora. Tente novamente em instantes.');
    } finally {
      setSending(false);
    }
  }

  async function rateStory(story: Story, rating: number) {
    if (!authenticated || ratingSaving) return;
    setRatingSaving(story.id);
    try {
      const response = await fetch('/api/v1/articles/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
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

  if (loading) {
    return <main className="shell"><div className="masthead"><span>ATRITO</span><span>REVISTA MATINAL</span></div><p className="status"><LoaderCircle size={16} /> Abrindo a edição</p></main>;
  }

  return (
    <main className="shell">
      <header className="masthead">
        <a className="wordmark" href="/" aria-label="Atrito, início">ATRITO<span>•</span></a>
        <span className="edition-mark">JORNAL DE LEITURA · PORTO ALEGRE</span>
        <span className="date-mark">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date())}</span>
      </header>

      <section className="opening">
        <p className="kicker">EDIÇÃO DA MANHÃ <span>—</span> 07:00</p>
        {edition ? (
          <>
            <h1>O dia pede<br /><em>atenção.</em></h1>
            <p className="intro">{edition.intro || 'A edição está sendo preparada a partir das fontes e preferências salvas.'}</p>
            <p className="edition-date">{edition.issue_date} <span>·</span> {edition.status}</p>
          </>
        ) : (
          <>
            <h1>Uma leitura<br /><em>com atrito.</em></h1>
            <p className="intro">Notícias, cultura e ensaios reunidos numa edição para ler sem pressa.</p>
            {!authenticated && <form className="signin" onSubmit={signInWithSharedPassword}>
              <label htmlFor="password">Senha de acesso</label>
              <div className="signin-row"><KeyRound size={17} /><input id="password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Digite a senha compartilhada" required /><button type="submit" disabled={sending}>{sending ? 'Verificando…' : 'Entrar'}</button></div>
            </form>}
          </>
        )}
        {notice && <p className="notice" role="status">{notice}</p>}
      </section>

      {edition && <section className="articles" aria-label="Artigos da edição">
        <div className="section-heading"><BookOpen size={18} /><h2>Leitura de hoje</h2><span>{edition.articles.length} TEXTOS</span></div>
        {edition.articles.map((story, index) => <article className="story" key={story.id}>
          <div className="story-index">{String(index + 1).padStart(2, '0')}</div>
          <div className="story-content">
            <p className="story-meta">{story.section === 'essay' ? 'ENSAIO' : 'NOTÍCIA'} · {story.source_name}{story.reading_minutes ? ' · ' + story.reading_minutes + ' MIN' : ''}</p>
            <h3><a href={story.canonical_url} target="_blank" rel="noreferrer">{story.title}<ArrowUpRight size={16} /></a></h3>
            {story.original_title && <p className="original-title">{story.original_title}</p>}
            <p className="story-summary">{story.summary}</p>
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
