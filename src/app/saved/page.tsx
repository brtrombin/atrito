import {redirect} from "next/navigation";
import {createServerSupabaseClient} from "@/lib/supabase/server";
import {SavedList} from "@/components/saved-list";
export const dynamic="force-dynamic";
export default async function SavedPage(){
 const db=await createServerSupabaseClient();const {data:auth}=await db.auth.getUser();if(!auth.user)redirect("/login");
 const {data}=await db.from("atrito_v2_saved_articles").select("created_at,article:atrito_v2_articles(id,title,canonical_url,source_name,published_at,summary)").eq("user_id",auth.user.id).order("created_at",{ascending:false});
 const articles=(data??[]).map((row:any)=>Array.isArray(row.article)?row.article[0]:row.article).filter(Boolean);
 return <SavedList articles={articles}/>;
}
