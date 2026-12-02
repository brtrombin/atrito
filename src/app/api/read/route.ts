import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
export async function POST(request:Request){
 const user=await getUser();if(!user)return NextResponse.json({error:"unauthorized"},{status:401});
 let body:any;try{body=await request.json();}catch{return NextResponse.json({error:"invalid_json"},{status:400});}
 if(typeof body?.article_id!=="string"||body.article_id.length>80||typeof body.read!=="boolean")return NextResponse.json({error:"invalid_input"},{status:400});
 const db=await createServerSupabaseClient();
 const result=body.read
  ?await db.from("atrito_v2_article_reads").upsert({user_id:user.id,article_id:body.article_id,read_at:new Date().toISOString()},{onConflict:"user_id,article_id"})
  :await db.from("atrito_v2_article_reads").delete().eq("user_id",user.id).eq("article_id",body.article_id);
 if(result.error)return NextResponse.json({error:"read_state_failed"},{status:500});
 return NextResponse.json({ok:true,read:body.read});
}
