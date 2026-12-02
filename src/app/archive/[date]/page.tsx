import {notFound,redirect} from "next/navigation";
import {createServerSupabaseClient} from "@/lib/supabase/server";
import {EditionReader} from "@/components/edition-reader";
export const dynamic="force-dynamic";
export default async function ArchiveEditionPage({params}:{params:Promise<{date:string}>}){
 const {date}=await params;if(!/^\d{4}-\d{2}-\d{2}$/.test(date))notFound();
 const db=await createServerSupabaseClient();const {data:auth}=await db.auth.getUser();if(!auth.user)redirect("/login");
 const {data:edition,error}=await db.from("atrito_v2_editions").select("id,issue_date,intro,section_editorials,status,edition_articles(section_key,position,article:atrito_v2_articles(id,title,canonical_url,source_name,published_at,region,kind,summary,why_relevant))").eq("user_id",auth.user.id).eq("issue_date",date).eq("status","published").maybeSingle();
 if(error||!edition)notFound();
 const articles=((edition as any).edition_articles??[]).filter((link:any)=>link.article).sort((a:any,b:any)=>a.position-b.position).map((link:any)=>({...link.article,section_key:link.section_key}));
 const {data:events}=await db.from("atrito_v2_cultural_events").select("id,title,starts_on,starts_at,venue,category,price_text,url,source_name").eq("edition_id",edition.id).order("starts_on");
 const {data:personalEvents}=await db.from("atrito_v2_personal_events").select("id,title,event_date,starts_at,location").eq("user_id",auth.user.id).gte("event_date",date).lte("event_date",date).order("event_date");
 const {data:saved}=await db.from("atrito_v2_saved_articles").select("article_id").eq("user_id",auth.user.id);
 const {data:reads}=await db.from("atrito_v2_article_reads").select("article_id").eq("user_id",auth.user.id);
 const {data:ratings}=await db.from("atrito_v2_article_feedback").select("article_id,rating").eq("user_id",auth.user.id);
 return <EditionReader email={auth.user.email??""} edition={{...edition,articles}} events={events??[]} personalEvents={personalEvents??[]} savedIds={(saved??[]).map((x:any)=>x.article_id)} readIds={(reads??[]).map((x:any)=>x.article_id)} initialRatings={Object.fromEntries((ratings??[]).map((x:any)=>[x.article_id,x.rating]))} databaseError=""/>;
}
