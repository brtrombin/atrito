import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
export const dynamic="force-dynamic";
function escapeXml(value:unknown){return String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");}
export async function GET(request:Request){
 try{
  const admin=createAdminClient();const email=(process.env.ATRI_TO_SHARED_LOGIN_EMAIL??"").trim().toLowerCase();
  const {data:users,error}=await admin.auth.admin.listUsers({page:1,perPage:1000});if(error)throw error;
  const owner=users.users.find(user=>user.email?.toLowerCase()===email);if(!owner)return new NextResponse("RSS unavailable",{status:503});
  const {data:edition}=await admin.from("atrito_v2_editions").select("id,issue_date,intro").eq("user_id",owner.id).eq("status","published").order("issue_date",{ascending:false}).limit(1).maybeSingle();
  if(!edition)return new NextResponse('<?xml version="1.0"?><rss version="2.0"><channel><title>Atrito</title><description>Nenhuma edição publicada.</description></channel></rss>',{headers:{"content-type":"application/rss+xml; charset=utf-8"}});
  const {data:links}=await admin.from("atrito_v2_edition_articles").select("article:atrito_v2_articles(title,canonical_url,source_name,published_at,summary)").eq("edition_id",edition.id).order("position");
  const items=(links??[]).flatMap((link:any)=>{const a=Array.isArray(link.article)?link.article[0]:link.article;if(!a?.canonical_url)return[];return ["<item>","<title>"+escapeXml(a.title)+"</title>","<link>"+escapeXml(a.canonical_url)+"</link>","<guid isPermaLink=\"true\">"+escapeXml(a.canonical_url)+"</guid>","<pubDate>"+new Date(a.published_at).toUTCString()+"</pubDate>","<description>"+escapeXml(a.summary)+"</description>","<source>"+escapeXml(a.source_name)+"</source>","</item>"].join("");}).join("");
  const origin=new URL(request.url).origin;
  const xml='<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Atrito</title><link>'+escapeXml(origin)+'</link><description>Revista matinal pessoal</description><language>pt-BR</language>'+items+'</channel></rss>';
  return new NextResponse(xml,{headers:{"content-type":"application/rss+xml; charset=utf-8","cache-control":"public, max-age=300"}});
 }catch(error){console.error("atrito.rss.failed",error instanceof Error?error.message:"Unknown");return NextResponse.json({error:"feed_unavailable"},{status:503});}
}
