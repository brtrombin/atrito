export function eventPageHasProof(html:string,event:{title:string;starts_on:string;venue:string}) {
 const strip=(value:string)=>value.replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&#39;/g,"'").replace(/&quot;/gi,'"').replace(/\s+/g," ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const target=strip(html);
 const title=strip(event.title),venue=strip(event.venue);
 const [year,month,day]=event.starts_on.split("-");
 const dateHints=[event.starts_on,day+"/"+month+"/"+year,day+"."+month+"."+year,strip(new Date(event.starts_on+"T12:00:00Z").toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"}))];
 let dateConfirmed=dateHints.some(hint=>target.includes(hint));
 const scripts=[...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
 for(const script of scripts){
  try{
   const root=JSON.parse(script[1]);
   const walk=(node:any):any[]=>{
    if(!node||typeof node!=="object")return[];
    if(Array.isArray(node))return node.flatMap(walk);
    return [node,...(Array.isArray(node["@graph"])?node["@graph"].flatMap(walk):[])];
   };
   for(const node of walk(root)){
    const type=Array.isArray(node["@type"])?node["@type"].join(" "):String(node["@type"]??"");
    if(!/event/i.test(type))continue;
    const start=String(node.startDate??"").slice(0,10);
    const place=typeof node.location==="string"?node.location:node.location?.name??node.location?.address?.streetAddress??"";
    const placeText=strip(String(place));
    if(start===event.starts_on)dateConfirmed=true;
    if(placeText&&(placeText.includes(venue)||venue.includes(placeText)))return dateConfirmed&&Boolean(placeText);
   }
  }catch{/* JSON-LD may contain unrelated or invalid data. */}
 }
 return dateConfirmed&&Boolean(title)&&target.includes(title)&&Boolean(venue)&&target.includes(venue);
}
