"use client";
import {useRouter} from "next/navigation";
export function SavedList({articles}:any){
 const router=useRouter();
 async function remove(id:string){const r=await fetch("/api/saved",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({article_id:id,saved:false})});if(r.ok)router.refresh();}
 return <main className="shell"><header className="mast"><a className="brand" href="/"><span className="mark">a</span><span className="brand-name">Atrito</span></a><nav className="mast-actions"><a href="/">Edição</a><a href="/archive">Arquivo</a><a href="/settings">Preferências</a></nav></header><section className="hero"><div><div className="date">Sua biblioteca pessoal</div><h1>Salvos<em>.</em></h1></div></section>{articles.length?articles.map((article:any)=><article className="archive-entry" key={article.id}><div className="date">{article.source_name} · {new Date(article.published_at).toLocaleDateString("pt-BR")}</div><h2><a href={article.canonical_url} target="_blank" rel="noreferrer">{article.title}</a></h2><p className="summary">{article.summary}</p><button className="save on" onClick={()=>remove(article.id)}>Remover dos salvos</button></article>):<p className="empty">Você ainda não guardou nenhuma leitura.</p>}</main>;
}
