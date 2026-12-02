import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { CREATORS } from "@/lib/editorial";
import { isIP } from "node:net";
const defaults=()=>({
 interest_profile:process.env.ATRI_TO_EDITORIAL_PROFILE||"Fotografia, pensamento crítico, política, design, escrita, filosofia, tecnologia, música, audiovisual, cultura, ciência e Porto Alegre.",
 creators:[...CREATORS],
 disabled_sources:[],
 excluded_topics:[],
 custom_sources:[],
 cultural_spaces:[]
});
function cleanList(value:unknown,max=80){return Array.isArray(value)?value.filter((x):x is string=>typeof x==="string").map(x=>x.trim()).filter(Boolean).slice(0,max):[];}
function normalize(value:any){
 const base=defaults();
 return {
  interest_profile:typeof value?.interest_profile==="string"?value.interest_profile.trim().slice(0,12000):base.interest_profile,
  creators:cleanList(value?.creators,100),
  disabled_sources:cleanList(value?.disabled_sources,100),
  excluded_topics:cleanList(value?.excluded_topics,100),
  cultural_spaces:cleanList(value?.cultural_spaces,100),
  custom_sources:Array.isArray(value?.custom_sources)?value.custom_sources.slice(0,20).flatMap((source:any)=>{
   if(typeof source?.name!=="string"||typeof source?.url!=="string")return[];
   try{
    const url=new URL(source.url.trim());
    if(url.protocol!=="https:"||url.username||url.password||isIP(url.hostname)||["localhost",".localhost",".local",".internal",".test"].some(suffix=>url.hostname===suffix||url.hostname.endsWith(suffix)))return[];
    const region=["rs","brazil","latin_america","world"].includes(source.region)?source.region:"world";
    const kind=["news","essay","article"].includes(source.kind)?source.kind:"article";
    return [{name:source.name.trim().slice(0,100),url:url.toString(),region,kind}].filter(item=>item.name.length>0);
   }catch{return[];}
  }):[]
 };
}
export async function GET(){
 const user=await getUser();if(!user)return NextResponse.json({error:"unauthorized"},{status:401});
 const db=await createServerSupabaseClient();
 const {data,error}=await db.from("atrito_v2_preferences").select("version,config_json,created_at").eq("user_id",user.id).order("version",{ascending:false}).limit(1).maybeSingle();
 if(error)return NextResponse.json({error:"preferences_unavailable"},{status:500});
 return NextResponse.json({version:data?.version??0,preferences:normalize(data?.config_json??defaults())});
}
export async function PUT(request:Request){
 const user=await getUser();if(!user)return NextResponse.json({error:"unauthorized"},{status:401});
 let body:any;try{body=await request.json();}catch{return NextResponse.json({error:"invalid_json"},{status:400});}
 const preferences=normalize(body?.preferences);
 if(!preferences.interest_profile)return NextResponse.json({error:"interest_profile_required"},{status:400});
 const db=await createServerSupabaseClient();
 const {data:last,error:readError}=await db.from("atrito_v2_preferences").select("version").eq("user_id",user.id).order("version",{ascending:false}).limit(1).maybeSingle();
 if(readError)return NextResponse.json({error:"preferences_unavailable"},{status:500});
 const version=Number(last?.version??0)+1;
 const {error}=await db.from("atrito_v2_preferences").insert({user_id:user.id,version,config_json:preferences});
 if(error)return NextResponse.json({error:"preferences_save_failed"},{status:500});
 return NextResponse.json({ok:true,version,preferences});
}
