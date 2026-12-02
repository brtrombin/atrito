import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
export async function POST(request:Request){
 const user=await getUser();if(!user)return NextResponse.json({error:"unauthorized"},{status:401});
 let body:any;try{body=await request.json();}catch{return NextResponse.json({error:"invalid_json"},{status:400});}
 if(typeof body?.article_id!=="string"||body.article_id.length>80||!Number.isInteger(body.rating)||body.rating<1||body.rating>5)return NextResponse.json({error:"invalid_input"},{status:400});
 const supabase=await createServerSupabaseClient();
 const {error}=await supabase.from("atrito_v2_article_feedback").upsert({user_id:user.id,article_id:body.article_id,rating:body.rating},{onConflict:"user_id,article_id"});
 if(error)return NextResponse.json({error:"feedback_failed"},{status:500});return NextResponse.json({ok:true});
}
