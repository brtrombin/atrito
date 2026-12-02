import Parser from "rss-parser";
import { FatalError, RetryableError } from "workflow";
import { createAdminClient } from "@/lib/supabase/admin";
import { SOURCES, CREATORS, CULTURAL_SPACES } from "@/lib/editorial";
import { canonicalUrl, inWindow, wordCount, isValidIsoDate } from "@/lib/normalize";
import { safeFetchText, extractPublishedDate, isDirectYouTubeVideo } from "@/lib/safe-fetch";
import { eventPageHasProof } from "@/lib/event-proof";

type Region="rs"|"brazil"|"latin_america"|"world";
type Candidate={title:string;url:string;source_name:string;published_at:string;region:Region;kind:"news"|"essay"|"article";excerpt:string;fallback?:boolean};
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
 const {data,error}=await db.rpc("atrito_v2_begin_workflow",{p_user_id:userId,p_issue_date:issueDate});
 if(error)throw error;
 return {skip:data===false};
}
async function collectStep(userId:string):Promise<Candidate[]>{
 "use step";
 const db=createAdminClient();
 const {data:pref}=await db.from("atrito_v2_preferences").select("config_json").eq("user_id",userId).order("version",{ascending:false}).limit(1).maybeSingle();
 const config=(pref?.config_json??{}) as any;
 const {data:history}=await db.from("atrito_v2_articles").select("canonical_url,title").eq("user_id",userId).order("created_at",{ascending:false}).limit(2000);
 const historyUrls=new Set((history??[]).map((row:any)=>row.canonical_url));
 const titleKey=(value:string)=>value.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const historyTitles=new Set((history??[]).map((row:any)=>titleKey(row.title)));
 const disabled=new Set<string>(config.disabled_sources??[]);
 const custom=Array.isArray(config.custom_sources)?config.custom_sources.flatMap((source:any)=>{
  if(typeof source?.name!=="string"||typeof source?.url!=="string")return[];
  try{const url=new URL(source.url);if(url.protocol!=="https:"||url.username||url.password||!["rs","brazil","latin_america","world"].includes(source.region)||!["news","essay","article"].includes(source.kind))return[];return [{name:source.name,url:url.toString(),region:source.region as Region,kind:source.kind as Candidate["kind"]}];}catch{return[];}
 }):[];
 const activeSources=[...SOURCES,...custom].filter(source=>!disabled.has(source.name));
 const results=await Promise.all(activeSources.map(async source=>{
  try{
   const upstream=await safeFetchText(source.url,{maxBytes:4_000_000,timeoutMs:10_000,maxRedirects:4,accept:"application/rss+xml, application/atom+xml, application/xml,text/xml"});
   const feed=await parser.parseString(upstream.text);return(feed.items??[]).slice(0,30).flatMap(item=>{
    const title=String(item.title??"").trim(),url=canonicalUrl(String(item.link??"")),date=item.isoDate||item.pubDate;
    const timestamp=date?Date.parse(date):NaN;
    if(!title||!url||!Number.isFinite(timestamp))return[];
    const published=new Date(timestamp).toISOString();
    const excerpt=String(item.contentSnippet??item.content??item.summary??"").replace(/\s+/g," ").slice(0,1500);
    if(!excerpt)return[];
    const kind=source.kind as Candidate["kind"];
    const ageHours=(Date.now()-timestamp)/3600000;
    if(kind==="news"&&ageHours>48)return[];
    if(kind==="article"&&ageHours>168)return[];
    if(kind==="essay"&&ageHours>42*24)return[];
    return [{title,url,source_name:source.name,published_at:published,region:source.region,kind,excerpt,fallback:kind==="essay"&&ageHours>72}];
   });
  }catch(error){console.warn("atrito.feed.failed",{source:source.name,message:error instanceof Error?error.message.slice(0,120):"Unavailable"});return[];}
 }));
 const seen=new Set<string>();const unique=results.flat().filter(item=>{if(seen.has(item.url)||historyUrls.has(item.url)||historyTitles.has(titleKey(item.title)))return false;seen.add(item.url);return true;});
 const hasFreshEssays=unique.some(item=>item.kind==="essay"&&!item.fallback);
 return unique.filter(item=>item.kind!=="essay"||!item.fallback||!hasFreshEssays).slice(0,280);
}
async function researchStep(userId:string,issueDate:string,candidates:Candidate[]):Promise<Research>{
 "use step";
 const key=process.env.PARALLEL_API_KEY?.trim();if(!key)throw new FatalError("Pesquisa editorial sem chave configurada.");
 if(!candidates.length)throw new Error("Nenhum candidato RSS passou pela validação.");
 const db=createAdminClient();
 const {data:pref}=await db.from("atrito_v2_preferences").select("config_json").eq("user_id",userId).order("version",{ascending:false}).limit(1).maybeSingle();
 const config=(pref?.config_json??{}) as any;
 const profile=String(config.interest_profile||process.env.ATRI_TO_EDITORIAL_PROFILE||"").slice(0,12000);
 const creators=Array.isArray(config.creators)?config.creators.filter((x:any)=>typeof x==="string").slice(0,100):CREATORS;
 const culturalSpaces=Array.isArray(config.cultural_spaces)?config.cultural_spaces.filter((x:any)=>typeof x==="string").slice(0,100):CULTURAL_SPACES;
 const excludedTopics=Array.isArray(config.excluded_topics)?config.excluded_topics.filter((x:any)=>typeof x==="string").slice(0,100):[];
 const {data:feedback}=await db.from("atrito_v2_article_feedback").select("rating,updated_at,article:atrito_v2_articles(title,source_name)").eq("user_id",userId).order("updated_at",{ascending:false}).limit(40);
 const feedbackNotes=(feedback??[]).flatMap((row:any)=>{const article=Array.isArray(row.article)?row.article[0]:row.article;return article?[{rating:row.rating,title:article.title,source:article.source_name}]:[];});
 const cultural=(process.env.ATRI_TO_CULTURAL_EVENTS??"").slice(0,9000);
 const prompt=[
 "Você edita a revista independente Atrito. Produza a edição em português brasileiro, com fatos verificáveis, contexto e diversidade.",
 "Data editorial: "+issueDate+". Fuso America/Sao_Paulo.",
 "Mapa editorial privado (usar apenas como preferência, não como biografia): "+profile,
 "Criadores para descoberta de vídeos: "+creators.join(", "),
 "Assuntos a evitar: "+excludedTopics.join(", "),
 "Sinais editoriais de avaliações anteriores (5 muito relevante, 1 pouco relevante): "+JSON.stringify(feedbackNotes),
 "Seções: Rio Grande do Sul, Brasil, Mundo (inclui América Latina), Ensaios, Artigos & vídeos.",
 "Abertura com 70–100 palavras, sem listar manchetes. Cada seção com itens recebe editorial próprio de 30–50 palavras, sem itens significa string vazia.",
 "Notícias 90–140 palavras em dois parágrafos curtos. Ensaios 20–100 palavras. Artigos e vídeos 30–120 palavras e justificativa editorial.",
 "Notícias devem ter até 48h, ensaios preferencialmente até 72h, artigos e vídeos até 7 dias. Ensaios fallback=true só podem ser usados se não houver ensaio recente e nunca devem ser apresentados como recentes. Não usar data futura, itens repetidos ou sem fonte e URL direta.",
 "Descobertas fora dos candidatos só entram com URL direta presente em citação web e data de publicação explícita.",
 "Agenda cultural POA/RS para os próximos 7 dias, somente eventos de confiança alta com página oficial citada, data e local claros. Não inclua compromissos pessoais.",
 "Espaços e instituições para verificar, sem inventar programação: "+culturalSpaces.join(", "),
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
 if(!response.ok){const detail=(await response.text()).slice(0,200);if(response.status===429||response.status>=500){const retry=Number(response.headers.get("retry-after")??"60");throw new RetryableError("Parallel temporariamente indisponível ("+response.status+"): "+detail,{retryAfter:Number.isFinite(retry)&&retry>0?retry*1000:60000});}throw new FatalError("Parallel rejeitou a pesquisa ("+response.status+"): "+detail);}
 const payload=await response.json() as any;const parts=(payload.output??[]).flatMap((item:any)=>item.type==="message"?item.content??[]:[]);
 const raw=payload.output_text||parts.find((part:any)=>part.type==="output_text")?.text;if(!raw)throw new Error("Pesquisa vazia.");
 const parsed=JSON.parse(raw);const evidence=parts.flatMap((part:any)=>part.annotations??[]).filter((a:any)=>a.type==="url_citation"&&typeof a.url==="string").flatMap((a:any)=>{const url=canonicalUrl(a.url);return url?[{url,title:a.title||new URL(url).hostname}]:[];});
 return {...parsed,evidence};
}
async function publishStep(userId:string,issueDate:string,candidates:Candidate[],result:Research){
 "use step";
 const now=Date.now(),byUrl=new Map(candidates.map(item=>[item.url,item])),evidence=new Map(result.evidence.map(item=>[item.url,item]));
 const hasFreshEssays=candidates.some(item=>item.kind==="essay"&&!item.fallback);
 const externalDates=new Map<string,string>();
 const externalItems=(result.articles??[]).filter((item:ResultArticle)=>{
  const url=canonicalUrl(item.url);
  return Boolean(url&&!byUrl.has(url)&&evidence.has(url));
 });
 await Promise.all(externalItems.map(async (item:ResultArticle)=>{
  const url=canonicalUrl(item.url);
  if(!url)return;
  if(item.kind==="video"&&!isDirectYouTubeVideo(url))return;
  try{
   const page=await safeFetchText(url,{maxBytes:2_000_000,timeoutMs:9_000,maxRedirects:3});
   const published=extractPublishedDate(page.text);
   if(published)externalDates.set(url,published);
  }catch(error){
   console.warn("atrito.external_date.unverified",{host:new URL(url).hostname});
  }
 }));
 const articles:ResultArticle[]=(result.articles??[]).flatMap((item:ResultArticle)=>{
  const url=canonicalUrl(item.url);if(!url)return[];
  const candidate=byUrl.get(url),proof=evidence.get(url);if(!candidate&&!proof)return[];
  const kind=item.kind,published=candidate?.published_at||externalDates.get(url)||null;
  if(!published)return[];
  if(kind==="video"&&!isDirectYouTubeVideo(url)&&!candidate)return[];
  const essayFallback=kind==="essay"&&!hasFreshEssays&&candidate?.fallback===true&&Date.now()-Date.parse(published)<=42*24*3600000;
  if(!(essayFallback||inWindow(published,kind,now)))return[];
  const region=candidate?.region||item.region;
  const section=kind==="essay"?"essays":kind==="article"||kind==="video"?"discoveries":region==="rs"?"rs":region==="brazil"?"brazil":"world";
  const words=wordCount(item.summary||"");
  if((kind==="news"&&(words<90||words>140))||(kind==="essay"&&(words<20||words>100))||((kind==="article"||kind==="video")&&(words<30||words>120)))return[];
  if(section!==item.section_key||!item.title?.trim()||!item.why_relevant?.trim())return[];
  return [{...item,url,section_key:section,source_name:candidate?.source_name||proof?.title||item.source_name,published_at:new Date(published).toISOString(),region,summary:item.summary.trim(),why_relevant:item.why_relevant.trim()}];
 });
 const titleKey=(value:string)=>value.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const unique=[...new Map(articles.map(item=>[item.url,item])).values()].filter((item,index,array)=>array.findIndex(other=>titleKey(other.title)===titleKey(item.title))===index).slice(0,16);
 if(!unique.length)throw new Error("Nenhum artigo passou pelas validações de fonte, data e resumo.");
 if(wordCount(result.intro||"")<70||wordCount(result.intro)>100)throw new Error("Abertura fora do limite de 70–100 palavras.");
 const editorials:Record<string,string>={};
 for(const key of sections){const has=unique.some(item=>item.section_key===key),copy=String(result.section_editorials?.[key]??"").trim(),count=wordCount(copy);if(has&&(count<30||count>50))throw new Error("Editorial de seção fora do limite: "+key);editorials[key]=has?copy:"";}
 const maxDate=new Date(issueDate+"T12:00:00-03:00");maxDate.setDate(maxDate.getDate()+7);const max=maxDate.toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
 const eventsWithProof=await Promise.all((result.events??[]).map(async (event:ResultEvent)=>{
  const url=canonicalUrl(event.url),proof=url?evidence.get(url):null;
  if(!url||!proof||event.confidence!=="high"||!event.venue?.trim()||!isValidIsoDate(event.starts_on)||event.starts_on<issueDate||event.starts_on>max)return null;
  try{
   const page=await safeFetchText(url,{maxBytes:2_000_000,timeoutMs:9_000,maxRedirects:3});
   if(!eventPageHasProof(page.text,{title:event.title,starts_on:event.starts_on,venue:event.venue}))return null;
   return {...event,url,source_name:proof.title||event.source_name};
  }catch{return null;}
 }));
 const events=eventsWithProof.filter((event):event is NonNullable<typeof event>=>Boolean(event));
 const db=createAdminClient();
 const {data,error}=await db.rpc("atrito_v2_publish_edition",{p_user_id:userId,p_issue_date:issueDate,p_intro:result.intro.trim(),p_section_editorials:editorials,p_articles:unique,p_events:events,p_evidence:result.evidence});
 if(error)throw error;
 await db.from("atrito_v2_workflow_runs").update({status:"succeeded",current_step:"published",finished_at:new Date().toISOString(),error_message:null}).eq("user_id",userId).eq("issue_date",issueDate);
 return {editionId:data,articles:unique.length,events:events.length};
}
async function syncPersonalAgendaStep(userId:string,issueDate:string){
 "use step";
 // Agenda privada, processada isoladamente e nunca enviada à pesquisa ou ao RSS.
 const records:Array<{source_key:string;title:string;event_date:string;starts_at:string|null;ends_at:string|null;location:string|null;source:string}>=[];
 const toTimestamp=(date:string,value:unknown)=>{
  if(typeof value!=="string"||!value.trim())return null;
  const text=value.trim();
  const local=text.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if(local){
   const parsed=new Date(date+"T"+local[1]+":"+local[2]+":"+(local[3]||"00")+"-03:00");
   return Number.isNaN(parsed.getTime())?null:parsed.toISOString();
  }
  const parsed=new Date(text);
  return Number.isNaN(parsed.getTime())?null:parsed.toISOString();
 };

 const raw=process.env.ATRI_TO_EVENT_RADAR_MD||"";
 if(raw.trim()){
  let parsed:any=null;
  try{parsed=JSON.parse(raw);}catch{/* Markdown is parsed below. */}
  const jsonEvents=Array.isArray(parsed)?parsed:Array.isArray(parsed?.events)?parsed.events:[];
  for(const item of jsonEvents.slice(0,500)){
   if(typeof item?.title!=="string"||typeof (item.event_date||item.date)!=="string")continue;
   const date=String(item.event_date||item.date).slice(0,10);
   if(!isValidIsoDate(date))continue;
   records.push({
    source_key:"md:"+String(item.id||item.title+date),
    title:item.title.slice(0,240),
    event_date:date,
    starts_at:toTimestamp(date,item.starts_at??item.time),
    ends_at:toTimestamp(date,item.ends_at),
    location:typeof item.location==="string"?item.location.slice(0,300):null,
    source:"private_markdown"
   });
  }

  if(!jsonEvents.length){
   for(const line of raw.split(/\r?\n/).slice(0,2000)){
    const clean=line.trim();
    if(!clean||clean.startsWith("|---")||clean.startsWith(":---"))continue;
    let date="",time="",title="",location:string|null=null;
    if(clean.includes("|")){
     const columns=clean.replace(/^\|/,"").replace(/\|$/,"").split("|").map(part=>part.trim()).filter(Boolean);
     const dateIndex=columns.findIndex(part=>/^\d{4}-\d{2}-\d{2}$/.test(part));
     if(dateIndex<0)continue;
     date=columns[dateIndex];
     const after=columns.slice(dateIndex+1);
     const timeIndex=after.findIndex(part=>/^\d{2}:\d{2}(?::\d{2})?$/.test(part));
     if(timeIndex>=0)time=after[timeIndex];
     const remaining=after.filter(part=>part!==time);
     title=remaining[0]||"";
     location=remaining[1]||null;
    }else{
     const dateMatch=clean.match(/(\d{4}-\d{2}-\d{2})/);
     if(!dateMatch)continue;
     date=dateMatch[1];
     const timeMatch=clean.match(/(?:^|\s)(\d{2}:\d{2}(?::\d{2})?)(?:\s|$)/);
     time=timeMatch?.[1]||"";
     title=clean.replace(/^[-*]\s*/,"").replace(/^\*\*/,"").replace(date,"").replace(time,"").replace(/\*\*/g,"").replace(/^[\s|:–—-]+|[\s|]+$/g,"").trim();
    }
    if(!isValidIsoDate(date)||title.length<2)continue;
    records.push({
     source_key:"md:"+date+":"+title.toLowerCase().slice(0,100),
     title:title.slice(0,240),
     event_date:date,
     starts_at:toTimestamp(date,time),
     ends_at:null,
     location:location?.slice(0,300)??null,
     source:"private_markdown"
    });
   }
  }
 }

 const icsUrl=process.env.ATRI_TO_ICAL_URL||"";
 if(icsUrl){
  try{
   const url=new URL(icsUrl);
   const approvedHost=(host:string)=>host==="icloud.com"||host.endsWith(".icloud.com")||host==="google.com"||host.endsWith(".google.com");
   if(url.protocol==="https:"&&approvedHost(url.hostname.toLowerCase())){
    const upstream=await safeFetchText(url.toString(),{maxBytes:2_000_000,timeoutMs:12_000,maxRedirects:3,accept:"text/calendar"});
    if(approvedHost(new URL(upstream.finalUrl).hostname.toLowerCase())){
     const lines=upstream.text.replace(/\r?\n[ \t]/g,"").split(/\r?\n/);
     let event:any=null;
     for(const line of lines){
      if(line==="BEGIN:VEVENT"){event={};continue;}
      if(line==="END:VEVENT"&&event){
       const unescape=(value:string)=>value.replace(/\\n/gi," ").replace(/\\,/g,",").replace(/\\;/g,";").replace(/\\\\/g,"\\");
       const summary=unescape(String(event.SUMMARY||""));
       const start=String(event.DTSTART||"");
       const end=String(event.DTEND||"");
       const dateMatch=start.match(/^(\d{4})(\d{2})(\d{2})/);
       if(summary&&dateMatch){
        const date=dateMatch[1]+"-"+dateMatch[2]+"-"+dateMatch[3];
        const parseIcsDate=(value:string,tzid:string|null)=>{
         const match=value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
         if(!match||!isValidIsoDate(match[1]+"-"+match[2]+"-"+match[3])||!match[4])return null;
         const day=match[1]+"-"+match[2]+"-"+match[3];
         const time=match[4]+":"+match[5]+":"+(match[6]||"00");
         if(match[7])return new Date(day+"T"+time+"Z").toISOString();
         const zone=tzid||"America/Sao_Paulo";
         try{
          const [year,month,datePart,hour,minute,second]=[+match[1],+match[2],+match[3],+match[4],+match[5],+(match[6]||"00")];
          const localAsUtc=Date.UTC(year,month-1,datePart,hour,minute,second);
          const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date(localAsUtc));
          const value=Object.fromEntries(parts.map(part=>[part.type,part.value]));
          const representedAsUtc=Date.UTC(+value.year,+value.month-1,+value.day,+value.hour,+value.minute,+value.second);
          const timestamp=localAsUtc-(representedAsUtc-localAsUtc);
          const parsedDate=new Date(timestamp);
          const check=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(parsedDate);
          return check.includes(day)&&check.includes(match[4]+":"+match[5])?parsedDate.toISOString():null;
         }catch{return null;}
        };
        records.push({
         source_key:"ics:"+String(event.UID||summary+date),
         title:summary.slice(0,240),
         event_date:date,
         starts_at:parseIcsDate(start,event.DTSTART_TZID||null),
         ends_at:parseIcsDate(end,event.DTEND_TZID||event.DTSTART_TZID||null),
         location:typeof event.LOCATION==="string"?unescape(event.LOCATION).slice(0,300):null,
         source:"ical"
        });
       }
       event=null;continue;
      }
      if(!event)continue;
      const separator=line.indexOf(":");
      if(separator<1)continue;
      const left=line.slice(0,separator),value=line.slice(separator+1);
      const key=left.split(";")[0].toUpperCase();
      if(["SUMMARY","DTSTART","DTEND","UID","LOCATION"].includes(key)){
       event[key]=value;
       if(key==="DTSTART"||key==="DTEND"){
        const tzid=left.match(/(?:^|;)TZID=([^;]+)/i)?.[1]||null;
        if(tzid)event[key+"_TZID"]=tzid;
       }
      }
     }
    }
   }
  }catch(error){
   console.warn("atrito.private_calendar.sync_unavailable",{kind:"ical",message:error instanceof Error?error.message.slice(0,100):"Unavailable"});
  }
 }

 if(!records.length)return 0;
 const db=createAdminClient();
 const unique=[...new Map(records.map(item=>[item.source_key,item])).values()];
 const {error}=await db.from("atrito_v2_personal_events").upsert(unique.map(item=>({user_id:userId,...item})),{onConflict:"user_id,source_key"});
 if(error)throw error;
 return unique.length;
}

async function failStep(userId:string,issueDate:string,message:string){
 "use step";
 const db=createAdminClient();await db.from("atrito_v2_workflow_runs").update({status:"failed",current_step:"failed",finished_at:new Date().toISOString(),error_message:message.slice(0,500)}).eq("user_id",userId).eq("issue_date",issueDate);
}
researchStep.maxRetries = 5;

export async function generateMorningEdition(issueDate:string){
 "use workflow";
 const userId=await ownerStep();const started=await beginStep(userId,issueDate);if(started.skip)return {status:"already_published",issueDate};
 try{await syncPersonalAgendaStep(userId,issueDate);const candidates=await collectStep(userId);const result=await researchStep(userId,issueDate,candidates);const published=await publishStep(userId,issueDate,candidates,result);return {status:"published",issueDate,...published};}
 catch(error){await failStep(userId,issueDate,error instanceof Error?error.message:"Falha desconhecida");throw error;}
}
