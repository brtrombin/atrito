import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
export const runtime = "nodejs";
function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function derived(email:string,password:string,key:string){return createHmac("sha256",key).update("atrito:supabase-auth:v1\0").update(email.toLowerCase()).update("\0").update(password).digest("base64url");}
export async function POST(request:Request){
  const expected=process.env.ATRI_TO_SHARED_LOGIN_PASSWORD??"";
  const email=(process.env.ATRI_TO_SHARED_LOGIN_EMAIL??"").trim().toLowerCase();
  const serverKey=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.VITE_SUPABASE_SECRET_KEY||process.env.VITE_SUPABASE_SERVICE_ROLE_KEY||"";
  if(!expected||!email||!serverKey)return NextResponse.json({error:"access_not_configured"},{status:503});
  let body:any;try{body=await request.json();}catch{return NextResponse.json({error:"invalid_json"},{status:400});}
  const supplied=typeof body?.password==="string"?body.password:"";
  if(!supplied||supplied.length>256||!equal(supplied,expected))return NextResponse.json({error:"invalid_credentials"},{status:401});
  try{
    const admin=createAdminClient();
    const {data:page,error:listError}=await admin.auth.admin.listUsers({page:1,perPage:1000});
    if(listError)throw listError;
    let owner=page.users.find(user=>user.email?.toLowerCase()===email);
    const password=derived(email,expected,serverKey);
    if(!owner){const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});if(error)throw error;owner=data.user;}
    const supabase=await createServerSupabaseClient();
    let signIn=await supabase.auth.signInWithPassword({email,password});
    if(signIn.error?.code==="invalid_credentials"){
      const {error:updateError}=await admin.auth.admin.updateUserById(owner.id,{password});
      if(updateError)throw updateError;
      signIn=await supabase.auth.signInWithPassword({email,password});
    }
    if(signIn.error)throw signIn.error;
    await admin.from("atrito_v2_profiles").upsert({user_id:owner.id,locale:"pt-BR",timezone:"America/Sao_Paulo"},{onConflict:"user_id"});
    return NextResponse.json({ok:true});
  }catch(error){console.error("atrito.login.failed",{message:error instanceof Error?error.message.slice(0,160):"Unknown"});return NextResponse.json({error:"access_unavailable"},{status:503});}
}
