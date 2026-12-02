import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { issueDateSaoPaulo } from "@/lib/normalize";
import { generateMorningEdition } from "@/workflows/daily-edition";
export const runtime="nodejs";
export const maxDuration=30;
function authorized(request:Request){const secret=process.env.CRON_SECRET??"";const supplied=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"")??"";const a=Buffer.from(secret),b=Buffer.from(supplied);return !!secret&&a.length===b.length&&timingSafeEqual(a,b);}
export async function GET(request:Request){
 if(!authorized(request))return NextResponse.json({error:"unauthorized"},{status:401});
 const issueDate=issueDateSaoPaulo();
 try{await start(generateMorningEdition,[issueDate]);return NextResponse.json({accepted:true,issueDate},{status:202});}
 catch(error){console.error("atrito.cron.start_failed",{issueDate,message:error instanceof Error?error.message.slice(0,160):"Unknown"});return NextResponse.json({error:"workflow_start_failed"},{status:503});}
}
