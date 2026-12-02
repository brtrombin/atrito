"use client";
import { useEffect, useState } from "react";
import { getOfflineEditions } from "@/lib/offline";

export function OfflineReader() {
  const [editions, setEditions] = useState<any[]>([]);
  const [active, setActive] = useState<any>(null);
  useEffect(() => { void getOfflineEditions().then(rows => { setEditions(rows); setActive(rows[0] ?? null); }); }, []);
  return <main className="shell">
    <header className="mast"><a className="brand" href="/"><span className="mark">a</span><span className="brand-name">Atrito</span></a><span className="eyebrow">Leitura offline</span></header>
    <section className="hero"><div><div className="date">Biblioteca local</div><h1>Offline<em>.</em></h1></div></section>
    {editions.length ? <>
      <nav className="tabs" aria-label="Edições disponíveis offline">
        {editions.map(row => <button key={row.issue_date} className={active?.issue_date===row.issue_date?"active":""} onClick={() => setActive(row)}>{new Date(row.issue_date+"T12:00:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short",year:"numeric"})}</button>)}
      </nav>
      {active ? <>
        <section className="intro"><div className="intro-label">Editorial</div><p>{active.intro}</p></section>
        {active.articles.map((article:any) => <article className="archive-entry" key={article.id}>
          <div className="date">{article.source_name} · {new Date(article.published_at).toLocaleDateString("pt-BR")}</div>
          <h2><a href={article.canonical_url} target="_blank" rel="noreferrer">{article.title}</a></h2>
          <p className="summary">{article.summary}</p>
          <p className="event-meta">{article.section_key} · {article.why_relevant}</p>
        </article>)}
      </> : null}
    </> : <p className="empty">Nenhuma edição foi armazenada para leitura offline. Abra uma edição enquanto estiver conectado.</p>}
    <p className="footer"><span>O conteúdo editorial é armazenado neste dispositivo, sem compromissos pessoais.</span><a href="/">Voltar</a></p>
  </main>;
}
