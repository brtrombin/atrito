import {redirect} from "next/navigation";
import {createServerSupabaseClient} from "@/lib/supabase/server";
export const dynamic="force-dynamic";
function dateLabel(value:string){return new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"long",year:"numeric",timeZone:"America/Sao_Paulo"}).format(new Date(value+"T12:00:00"));}
export default async function ArchivePage(){
 const db=await createServerSupabaseClient();const {data:auth}=await db.auth.getUser();if(!auth.user)redirect("/login");
 const {data:editions,error}=await db.from("atrito_v2_editions").select("id,issue_date,intro,published_at,edition_articles(article_id)").eq("user_id",auth.user.id).eq("status","published").order("issue_date",{ascending:false}).limit(20);
 return <main className="shell"><header className="mast"><a className="brand" href="/"><span className="mark">a</span><span className="brand-name">Atrito</span></a><nav className="mast-actions"><a href="/">Edição</a><a href="/saved">Salvos</a><a href="/settings">Preferências</a></nav></header><section className="hero"><div><div className="date">Leituras anteriores</div><h1>Arquivo<em>.</em></h1></div></section>{error?<p className="notice">O arquivo ainda não está disponível. Verifique a configuração do banco v2.</p>:null}{editions?.length?editions.map((edition:any)=><article className="archive-entry" key={edition.id}><div className="date">{dateLabel(edition.issue_date)}</div><h2><a href={"/archive/"+edition.issue_date}>{edition.intro}</a></h2><p className="event-meta">{edition.edition_articles?.length??0} itens · {edition.published_at?new Date(edition.published_at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}):""}</p></article>):<p className="empty">As edições publicadas aparecerão aqui.</p>}</main>;
}
