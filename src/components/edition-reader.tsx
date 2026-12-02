"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type SectionKey = "rs" | "brazil" | "world" | "essays" | "discoveries";
type Article = { id:string; title:string; canonical_url:string; source_name:string; published_at:string; region:string; kind:string; section_key:SectionKey; summary:string; why_relevant:string };
const sections: Array<{key:SectionKey|"all";label:string}> = [
  {key:"all",label:"Edição"},{key:"rs",label:"Rio Grande do Sul"},{key:"brazil",label:"Brasil"},
  {key:"world",label:"Mundo"},{key:"essays",label:"Ensaios"},{key:"discoveries",label:"Artigos & vídeos"}
];
const names:Record<SectionKey,string> = {rs:"Rio Grande do Sul",brazil:"Brasil",world:"Mundo",essays:"Ensaios",discoveries:"Artigos & vídeos"};
function dateLabel(value:string) { return new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"short",timeZone:"America/Sao_Paulo"}).format(new Date(value.length===10?value+"T12:00:00":value)); }
function kindLabel(kind:string) { return ({news:"Notícia",essay:"Ensaio",article:"Artigo",video:"Vídeo"} as Record<string,string>)[kind] ?? "Leitura"; }

import { DashboardPanel } from "@/components/dashboard-panel";
import { OfflineCache } from "@/components/offline-cache";
import { clearOfflineEditions } from "@/lib/offline";

export function EditionReader({email,edition,events,personalEvents,savedIds,readIds,dashboard,initialRatings={},databaseError}:any) {
  const [active,setActive] = useState<SectionKey|"all">("all");
  const [query,setQuery] = useState("");
  const [saved,setSaved] = useState<Set<string>>(()=>new Set(savedIds));
  const [read,setRead] = useState<Set<string>>(()=>new Set(readIds));
  const [ratings,setRatings] = useState<Record<string,number>>(initialRatings);
  const [notice,setNotice] = useState("");
  const router = useRouter();
  const articles:Article[] = edition?.articles ?? [];
  const filtered = useMemo(()=>articles.filter(article=>
    (active==="all"||article.section_key===active) &&
    (!query||(article.title+" "+article.summary+" "+article.source_name).toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")))
  ),[articles,active,query]);

  async function save(id:string) {
    const next=!saved.has(id);
    setSaved(old=>{const copy=new Set(old);next?copy.add(id):copy.delete(id);return copy;});
    const response=await fetch("/api/saved",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({article_id:id,saved:next})});
    if(!response.ok){setSaved(old=>{const copy=new Set(old);next?copy.delete(id):copy.add(id);return copy;});setNotice("Não foi possível salvar esta alteração.");}
  }
  async function toggleRead(id:string) {
    const next=!read.has(id);
    setRead(old=>{const copy=new Set(old);next?copy.add(id):copy.delete(id);return copy;});
    const response=await fetch("/api/read",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({article_id:id,read:next})});
    if(!response.ok){setRead(old=>{const copy=new Set(old);next?copy.delete(id):copy.add(id);return copy;});setNotice("Não foi possível atualizar o estado de leitura.");}
  }
  async function rate(id:string,value:number) {
    setRatings(old=>({...old,[id]:value}));
    const response=await fetch("/api/feedback",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({article_id:id,rating:value})});
    if(!response.ok)setNotice("Não foi possível registrar a avaliação.");
  }
  async function logout(){await fetch("/api/auth/logout",{method:"POST"});await clearOfflineEditions();router.replace("/login");router.refresh();}
  return <main className="shell">
    <OfflineCache edition={edition}/>
    <header className="mast"><a className="brand" href="/"><span className="mark">a</span><span><span className="brand-name">Atrito</span><br/><span className="eyebrow">Revista pessoal independente</span></span></a><nav className="mast-actions"><a href="/saved">Salvos</a><a href="/archive">Arquivo</a><a href="/settings">Preferências</a><a href="/offline">Offline</a><a href="/feed.xml">RSS</a><button onClick={logout} title={email}>Sair</button></nav></header>
    <section className="hero"><div><div className="date">Publicação pessoal · {edition?dateLabel(edition.issue_date):"Edição diária"}</div><h1>Atrito<em>.</em></h1></div><div className="edition-id">{edition?"EDIÇÃO "+edition.issue_date.replaceAll("-","."):"JORNALISMO · CULTURA · IDEIAS"}</div></section>
    <section className="intro"><div className="intro-label">Editorial de abertura</div>{edition?.intro?<p>{edition.intro}</p>:<p className="empty">A próxima edição ainda não foi publicada. Não exibimos conteúdo fictício nem manchetes de demonstração.</p>}</section>
    <DashboardPanel snapshot={dashboard}/>
    {databaseError?.includes("atrito_v2_")?<div className="notice">O banco da nova versão ainda não foi preparado. A migration 0004 do repositório precisa ser aplicada.</div>:null}
    {notice?<div className="notice" role="status">{notice}</div>:null}
    <nav className="tabs" aria-label="Seções">{sections.map(s=><button key={s.key} className={active===s.key?"active":""} onClick={()=>setActive(s.key)}>{s.label}</button>)}</nav>
    <div className="grid"><section>
      <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}><span className="kicker">{active==="all"?"Leitura selecionada":names[active]}</span><input className="search" aria-label="Buscar na edição" placeholder="Buscar nesta edição…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      {active==="all"?sections.slice(1).map(section=>{
        const rows=filtered.filter(article=>article.section_key===section.key);
        if(!rows.length)return null;
        return <section key={section.key}><div className="heading"><h2>{section.label}</h2><span className="kicker">{rows.length} itens</span></div>{edition?.section_editorials?.[section.key]?<p className="section-editorial">{edition.section_editorials[section.key]}</p>:null}{rows.map(article=><ArticleCard key={article.id} article={article} saved={saved.has(article.id)} read={read.has(article.id)} rating={ratings[article.id]??0} onSave={()=>save(article.id)} onRead={()=>toggleRead(article.id)} onRate={v=>rate(article.id,v)}/>)}</section>;
      }):<><div className="heading"><h2>{names[active]}</h2><span className="kicker">{filtered.length} itens</span></div>{edition?.section_editorials?.[active]?<p className="section-editorial">{edition.section_editorials[active]}</p>:null}{filtered.map(article=><ArticleCard key={article.id} article={article} saved={saved.has(article.id)} read={read.has(article.id)} rating={ratings[article.id]??0} onSave={()=>save(article.id)} onRead={()=>toggleRead(article.id)} onRate={v=>rate(article.id,v)}/>)}</>}
      {!filtered.length?<p className="empty" style={{paddingTop:28}}>Nenhum item disponível nesta seleção.</p>:null}
    </section><aside className="side">
      <section className="side-block"><h2 className="side-title">Agenda cultural · Porto Alegre</h2>{events?.length?events.map((event:any)=><article className="event" key={event.id}><div className="event-date">{dateLabel(event.starts_on)}</div><h3><a href={event.url} target="_blank" rel="noreferrer">{event.title}</a></h3><div className="event-meta">{event.venue}{event.starts_at?" · "+String(event.starts_at).slice(0,5):""}</div><div className="event-meta">{event.category}{event.price_text?" · "+event.price_text:""}</div></article>):<p className="event-meta">Nenhum evento confirmado nesta edição.</p>}</section>
      <section className="side-block private"><h2 className="side-title">Sua agenda privada</h2>{personalEvents?.length?personalEvents.map((event:any)=><article className="event" key={event.id}><div className="event-date">{dateLabel(event.event_date)}</div><h3>{event.title}</h3><div className="event-meta">{event.location??""}</div></article>):<p>Nenhum compromisso registrado para os próximos dias.</p>}</section>
    </aside></div>
    <footer className="footer"><span>Atrito · Uma revista, todos os dias.</span><span>Curadoria pessoal · Porto Alegre · Brasil</span></footer>
  </main>;
}
function ArticleCard({article,saved,read,rating,onSave,onRead,onRate}:{article:Article;saved:boolean;read:boolean;rating:number;onSave:()=>void;onRead:()=>void;onRate:(v:number)=>void}) {
  return <article className={"story"+(read?" read":"")}><div><div className="type">{kindLabel(article.kind)} · {names[article.section_key]}</div><h3><a href={article.canonical_url} target="_blank" rel="noreferrer">{article.title}</a></h3><p className="summary">{article.summary}</p>{article.why_relevant?<p className="why">{article.why_relevant}</p>:null}<div className="story-meta"><span>{article.source_name}</span><span>{dateLabel(article.published_at)}</span></div></div><div className="actions"><button className={"save"+(saved?" on":"")} onClick={onSave}>{saved?"Guardado":"Guardar"}</button><button className="read-toggle" onClick={onRead}>{read?"Marcar não lido":"Marcar lido"}</button><div className="stars" aria-label="Avaliar relevância">{[1,2,3,4,5].map(v=><button key={v} className={v<=rating?"on":""} aria-label={"Avaliar "+v} onClick={()=>onRate(v)}>★</button>)}</div></div></article>;
}
