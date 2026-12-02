export type DashboardMetric={label:string;value:string;detail:string;source:string;sourceUrl:string;asOf:string};
export type DashboardSnapshot={currency:DashboardMetric|null;ibovespa:DashboardMetric|null;weather:DashboardMetric|null;uv:DashboardMetric|null;fetchedAt:string};
async function safeJson(url:string,headers:Record<string,string>={}){
 const response=await fetch(url,{headers,signal:AbortSignal.timeout(7000),next:{revalidate:900}});
 if(!response.ok)throw new Error("Source status "+response.status);
 return response.json();
}
function formatBRL(value:number){return value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});}
function weatherLabel(code:number){
 const labels:Record<number,string>={0:"Céu limpo",1:"Predominantemente limpo",2:"Parcialmente nublado",3:"Nublado",45:"Nevoeiro",48:"Nevoeiro com geada",51:"Garoa leve",53:"Garoa",55:"Garoa intensa",61:"Chuva leve",63:"Chuva",65:"Chuva forte",71:"Neve leve",73:"Neve",75:"Neve forte",80:"Pancadas leves",81:"Pancadas",82:"Pancadas fortes",95:"Trovoadas",96:"Trovoadas com granizo",99:"Trovoadas intensas"};
 return labels[code]??"Condição variável";
}
async function currency():Promise<DashboardMetric|null>{
 try{
  const rows=await safeJson("https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados/ultimos/1?formato=json");
  const row=Array.isArray(rows)?rows[0]:null;const value=Number(String(row?.valor??"").replace(",","."));
  if(!row||!Number.isFinite(value))return null;
  return {label:"Dólar PTAX",value:formatBRL(value),detail:"Venda, série diária do Banco Central",source:"Banco Central do Brasil",sourceUrl:"https://dadosabertos.bcb.gov.br/dataset/1-taxa-de-cambio---livre---dolar-americano-venda---diario",asOf:row.data};
 }catch{return null;}
}
async function ibovespa():Promise<DashboardMetric|null>{
 try{
  const payload=await safeJson("https://query1.finance.yahoo.com/v8/finance/chart/%5EBVSP?range=5d&interval=1d",{"user-agent":"Mozilla/5.0 Atrito/2.0"});
  const chart=payload?.chart?.result?.[0];const quote=chart?.indicators?.quote?.[0];const closes=(quote?.close??[]).filter((x:any)=>typeof x==="number");
  const value=Number(chart?.meta?.regularMarketPrice??closes.at(-1));
  const previous=Number(chart?.meta?.previousClose??chart?.meta?.chartPreviousClose);
  const timestamp=Number(chart?.meta?.regularMarketTime??chart?.timestamp?.at(-1));
  if(!Number.isFinite(value)||!timestamp)return null;
  const change=Number.isFinite(previous)&&previous>0?((value-previous)/previous)*100:null;
  const detail=change===null?"Última cotação":(change>=0?"+":"")+change.toFixed(2).replace(".",",")+"% em relação ao fechamento anterior";
  return {label:"Ibovespa",value:new Intl.NumberFormat("pt-BR",{maximumFractionDigits:0}).format(value)+" pts",detail,source:"Yahoo Finance",sourceUrl:"https://finance.yahoo.com/quote/%5EBVSP/",asOf:new Date(timestamp*1000).toISOString()};
 }catch{return null;}
}
async function weather():Promise<{weather:DashboardMetric|null;uv:DashboardMetric|null}>{
 try{
  const url="https://api.open-meteo.com/v1/forecast?latitude=-30.0346&longitude=-51.2177&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=uv_index&daily=temperature_2m_max,temperature_2m_min,uv_index_max&timezone=America%2FSao_Paulo&forecast_days=1";
  const data=await safeJson(url);const current=data.current;if(!current)return {weather:null,uv:null};
  const uvTimes=data.hourly?.time??[];let nearest=0;let distance=Infinity;
  uvTimes.forEach((value:string,index:number)=>{const diff=Math.abs(Date.parse(value)-Date.parse(current.time));if(diff<distance){distance=diff;nearest=index;}});
  const uvNow=Number(data.hourly?.uv_index?.[nearest]),uvMax=Number(data.daily?.uv_index_max?.[0]);
  const maximum=Number(data.daily?.temperature_2m_max?.[0]),minimum=Number(data.daily?.temperature_2m_min?.[0]);
  const weatherMetric={
   label:"Porto Alegre",value:Math.round(Number(current.temperature_2m))+" °C",
   detail:weatherLabel(Number(current.weather_code))+", sensação de "+Math.round(Number(current.apparent_temperature))+" °C, vento "+Math.round(Number(current.wind_speed_10m))+" km/h, máxima "+Math.round(maximum)+" °C, mínima "+Math.round(minimum)+" °C",
   source:"Open-Meteo",sourceUrl:"https://open-meteo.com/en/docs",asOf:current.time
  };
  const uvMetric=Number.isFinite(uvNow)?{
   label:"Índice UV",value:uvNow.toLocaleString("pt-BR",{maximumFractionDigits:1}),
   detail:Number.isFinite(uvMax)?"Máximo previsto hoje: "+uvMax.toLocaleString("pt-BR",{maximumFractionDigits:1}):"Índice horário estimado",
   source:"Open-Meteo",sourceUrl:"https://open-meteo.com/en/docs",asOf:current.time
  }:null;
  return {weather:weatherMetric,uv:uvMetric};
 }catch{return {weather:null,uv:null};}
}
export async function getDashboardSnapshot():Promise<DashboardSnapshot>{
 const [currencyResult,ibovespaResult,weatherResult]=await Promise.all([currency(),ibovespa(),weather()]);
 return {currency:currencyResult,ibovespa:ibovespaResult,weather:weatherResult.weather,uv:weatherResult.uv,fetchedAt:new Date().toISOString()};
}
