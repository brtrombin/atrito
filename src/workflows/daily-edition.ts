import Parser from "rss-parser";
import { FatalError } from "workflow";
import { createAdminClient } from "@/lib/supabase/admin";
import { SOURCES, CREATORS } from "@/lib/editorial";
import { canonicalUrl, inWindow, wordCount } from "@/lib/normalize";

type Region="rs"|"brazil"|"latin_america"|"world";
type Candidate={title:string;url:string;source_name:string;published_at:string;region:Region;kind:"news"|"essay"|"article";excerpt:string};
type ResultArticle={title:string;original_title:string;url:string;source_name:string;published_at:string;region:"rs"|"brazil"|"latin_america"|"world";kind:"news"|"essay"|"article"|"video";section_key:"rs"|"brazil"|"world"|"essays"|"discoveries";summary:string;why_relevant:string};
type ResultEvent={title:string;starts_on:string;ends_on:string;starts_at:string;venue:string;address:string;category:string;price_text:string;description:string;url:string;source_name:string;confidence:"high"|"medium"|"unconfirmed"};
type Research={intro:string;section_editorials:Record<string,string>;articles:ResultArticle[];events:ResultEvent[];evidence:Array<{url:string;title:string}>};
const parser=new Parser({timeout:10000,headers:{"user-agent":"AtritoMagazine/2.0"}});
const sections=["rs","brazil","world","essays","discoveries"] as const;
async function ownerStep(){
 "use step";
 const email=(process.env.ATRI_TO_SHARED_LOGIN_EMAIL??"").trim().toLowerCase();if(!email)throw new FatalError("Conta proprietária não configurada.");
 const db=createAdminClient();const {data,error}=await db.auth.admin.listUsers({page:1,perPage:1000});if(error)throw error;
 const user=data.users.find(item=>item.email?.toLowerCase()===email);if(!user)throw new FatalError("Conta proprietária não inicializada.");
 return user.id;
}
async function beginStep(userId:string,issueDate:string){
 "use step";
 const db=createAdminClient();
 const {data:existing}=await db.from("atrito_v2_editions").select("id,status").eq("user_id",userId).eq("issue_date",issueDate).maybeSingle();
 if(existing?.status==="published")return {skip:true};
 const {error}=await db.from("atrito_v2_workflow_runs").upsert({user_id:userId,issue_date:issueDate,status:"running",current_step:"collecting",started_at:new Date().toISOString(),finished_at:null,error_message:null},{onConflict:"user_id,issue_date"});
 if(error)throw error;return {skip:false};
}
async function collectStep():Promise<Candidate[]>{
 "use step";
 const results=await Promise.all(SOURCES.map(async source=>{
  try{
   const response=await fetch(source.url,{headers:{accept:"application/rss+xml, application/atom+xml, application/xml"},signal:AbortSignal.timeout(10000),redirect:"follow"});
   if(!response.ok)return[];const xml=await response.text();if(xml.length>4_000_000)return[];
   const feed=await parser.parseString(xml);return(feed.items??[]).slice(0,30).flatMap(item=>{
    const title=String(item.title??"").trim(),url=canonicalUrl(String(item.link??"")),date=item.isoDate||item.pubDate;
    const published=date?new Date(date).toISOString():"",excerpt=String(item.contentSnippet??item.content??item.summary??"").replace(/\s+/g," ").slice(0,1500);
    if(!title||!url||!published||!excerpt)return[];
    const kind=source.kind as Candidate["kind"];
    if(!inWindow(published,kind==="news"?"news":kind==="essay"?"essay":"article"))return[];
    return [{title,url,source_name:source.name,published_at:published,region:source.region,kind,excerpt}];
   });
  }catch(error){console.warn("atrito.feed.failed",{source:source.name,message:error instanceof Error?error.message.slice(0,120):"Unavailable"});return[];}
 }));
 const seen=new Set<string>();return results.flat().filter(item=>{if(seen.has(item.url))return false;seen.add(item.url);return true;}).slice(0,240);
}
async function researchStep(issueDate:string,candidates:Candidate[]):Promise<Research>{
 "use step";
 const key=process.env.PARALLEL_API_KEY?.trim();if(!key)throw new FatalError("Pesquisa editorial sem chave configurada.");
 if(!candidates.length)throw new Error("Nenhum candidato RSS passou pela validação.");
 const profile=(process.env.ATRI_TO_EDITORIAL_PROFILE??"").slice(0,12000);
 const cultural=(process.env.ATRI_TO_CULTURAL_EVENTS??"").slice(0,9000);
 const prompt=[
 "Você edita a revista independente Atrito. Produza a edição em português brasileiro, com fatos verificáveis, contexto e diversidade.",
 "Data editorial: "+issueDate+". Fuso America/Sao_Paulo.",
 "Mapa editorial privado (usar apenas como preferência, não como biografia): "+profile,
 "Criadores para descoberta de vídeos: "+CREATORS.join(", "),
 "Seções: Rio Grande do Sul, Brasil, Mundo (inclui América Latina), Ensaios, Artigos & vídeos.",
 "Abertura com 70–100 palavras, sem listar manchetes. Cada seção com itens recebe editorial próprio de 30–50 palavras, sem itens significa string vazia.",
 "Notícias 90–140 palavras em dois parágrafos curtos. Ensaios 20–100 palavras. Artigos e vídeos 30–120 palavras e justificativa editorial.",
 "Notícias devem ter até 48h, ensaios até 72h, artigos e vídeos até 7 dias. Não usar data futura, nem itens repetidos, sem fonte ou sem URL direta.",
 "Descobertas fora dos candidatos só entram com URL direta presente em citação web e data de publicação explícita.",
 "Agenda cultural POA/RS para os próximos 7 dias, somente eventos de confiança alta com página oficial citada, data e local claros. Não inclua compromissos pessoais.",
 "Sem evidência suficiente, retorne menos itens, sem inventar fonte, URL, data, horário, preço, local ou programação.",
 "Snapshot público de eventos culturais (pode estar vazio): "+cultural,
 "Candidatos RSS: "+JSON.stringify(candidates)
 ].join("\n\n");
 const schema={
  type:"object",additionalProperties:false,
  properties:{
   intro:{type:"string"},
   section_editorials:{type:"object",additionalProperties:false,properties:{rs:{type:"string"},brazil:{type:"string"},world:{type:"string"},essays:{type:"string"},discoveries:{type:"string"}},required:[...sections]},
   articles:{type:"array",items:{type:"object",additionalProperties:false,properties:{
    title:{type:"string"},original_title:{type:"string"},url:{type:"string"},source_name:{type:"string"},published_at:{type:"string"},
    region:{type:"string",enum:["rs","brazil","latin_america","world"]},kind:{type:"string",enum:["news","essay","article","video"]},
    section_key:{type:"string",enum:[...sections]},summary:{type:"string"},why_relevant:{type:"string"}
   },required:["title","original_title","url","source_name","published_at","region","kind","section_key","summary","why_relevant"]}},
   events:{type:"array",items:{type:"object",additionalProperties:false,properties:{
    title:{type:"string"},starts_on:{type:"string"},ends_on:{type:"string"},starts_at:{type:"string"},venue:{type:"string"},address:{type:"string"},
    category:{type:"string"},price_text:{type:"string"},description:{type:"string"},url:{type:"string"},source_name:{type:"string"},confidence:{type:"string",enum:["high","medium","unconfirmed"]}
   },required:["title","starts_on","ends_on","starts_at","venue","address","category","price_text","description","url","source_name","confidence"]}}
  },required:["intro","section_editorials","articles","events"]
 };
 const response=await fetch("https://api.parallel.ai/v1/responses",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+key},
  body:JSON.stringify({model:"parallel",reasoning:{effort:"medium"},tools:[{type:"web_search"}],text:{format:{type:"json_schema",name:"atrito_daily",strict:true,schema}},input:prompt}),
  signal:AbortSignal.timeout(150000)});
 if(!response.ok)throw new Error("Parallel retornou "+response.status+": "+(await response.text()).slice(0,200));
 const payload=await response.json() as any;const parts=(payload.output??[]).flatMap((item:any)=>item.type==="message"?item.content??[]:[]);
 const raw=payload.output_text||parts.find((part:any)=>part.type==="output_text")?.text;if(!raw)throw new Error("Pesquisa vazia.");
 const parsed=JSON.parse(raw);const evidence=parts.flatMap((part:any)=>part.annotations??[]).filter((a:any)=>a.type==="url_citation"&&typeof a.url==="string").flatMap((a:any)=>{const url=canonicalUrl(a.url);return url?[{url,title:a.title||new URL(url).hostname}]:[];});
 return {...parsed,evidence};
}
async function publishStep(userId:string,issueDate:string,candidates:Candidate[],result:Research){
 "use step";
 const now=Date.now(),byUrl=new Map(candidates.map(item=>[item.url,item])),evidence=new Map(result.evidence.map(item=>[item.url,item]));
 const articles:ResultArticle[]=(result.articles??[]).flatMap((item:ResultArticle)=>{
  const url=canonicalUrl(item.url);if(!url)return[];
  const candidate=byUrl.get(url),proof=evidence.get(url);if(!candidate&&!proof)return[];
  const kind=item.kind,published=candidate?.published_at||item.published_at;if(!published||!inWindow(published,kind,now))return[];
  const region=candidate?.region||item.region;
  const section=kind==="essay"?"essays":kind==="article"||kind==="video"?"discoveries":region==="rs"?"rs":region==="brazil"?"brazil":"world";
  const words=wordCount(item.summary||"");
  if((kind==="news"&&(words<90||words>140))||(kind==="essay"&&(words<20||words>100))||((kind==="article"||kind==="video")&&(words<30||words>120)))return[];
  if(section!==item.section_key||!item.title?.trim()||!item.why_relevant?.trim())return[];
  return [{...item,url,section_key:section,source_name:candidate?.source_name||proof?.title||item.source_name,published_at:new Date(published).toISOString(),region,summary:item.summary.trim(),why_relevant:item.why_relevant.trim()}];
 });
 const unique=[...new Map(articles.map(item=>[item.url,item])).values()].slice(0,16);
 if(!unique.length)throw new Error("Nenhum artigo passou pelas validações de fonte, data e resumo.");
 if(wordCount(result.intro||"")<70||wordCount(result.intro)>100)throw new Error("Abertura fora do limite de 70–100 palavras.");
 const editorials:Record<string,string>={};
 for(const key of sections){const has=unique.some(item=>item.section_key===key),copy=String(result.section_editorials?.[key]??"").trim(),count=wordCount(copy);if(has&&(count<30||count>50))throw new Error("Editorial de seção fora do limite: "+key);editorials[key]=has?copy:"";}
 const maxDate=new Date(issueDate+"T12:00:00-03:00");maxDate.setDate(maxDate.getDate()+7);const max=maxDate.toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
 const events=(result.events??[]).flatMap((event:ResultEvent)=>{const url=canonicalUrl(event.url),proof=url?evidence.get(url):null;if(!url||!proof||event.confidence!=="high"||!event.venue?.trim()||event.starts_on<issueDate||event.starts_on>max)return[];return [{...event,url,source_name:proof.title||event.source_name}];});
 const db=createAdminClient();
 const {data,error}=await db.rpc("atrito_v2_publish_edition",{p_user_id:userId,p_issue_date:issueDate,p_intro:result.intro.trim(),p_section_editorials:editorials,p_articles:unique,p_events:events,p_evidence:result.evidence});
 if(error)throw error;
 await db.from("atrito_v2_workflow_runs").update({status:"succeeded",current_step:"published",finished_at:new Date().toISOString(),error_message:null}).eq("user_id",userId).eq("issue_date",issueDate);
 return {editionId:data,articles:unique.length,events:events.length};
}
async function failStep(userId:string,issueDate:string,message:string){
 "use step";
 const db=createAdminClient();await db.from("atrito_v2_workflow_runs").update({status:"failed",current_step:"failed",finished_at:new Date().toISOString(),error_message:message.slice(0,500)}).eq("user_id",userId).eq("issue_date",issueDate);
}
export async function generateMorningEdition(issueDate:string){
 "use workflow";
 const userId=await ownerStep();const started=await beginStep(userId,issueDate);if(started.skip)return {status:"already_published",issueDate};
 try{const candidates=await collectStep();const result=await researchStep(issueDate,candidates);const published=await publishStep(userId,issueDate,candidates,result);return {status:"published",issueDate,...published};}
 catch(error){await failStep(userId,issueDate,error instanceof Error?error.message:"Falha desconhecida");throw error;}
}
