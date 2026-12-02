"use client";
import {useEffect,useState} from "react";
const toLines=(items:string[])=>items.join("\n");
const fromLines=(value:string)=>value.split("\n").map(x=>x.trim()).filter(Boolean);
export function SettingsForm(){
 const [profile,setProfile]=useState("");
 const [creators,setCreators]=useState("");
 const [disabled,setDisabled]=useState("");
 const [excluded,setExcluded]=useState("");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 useEffect(()=>{let active=true;fetch("/api/preferences").then(async r=>{if(!r.ok)throw new Error("Não foi possível carregar as preferências.");return r.json();}).then(data=>{if(!active)return;setProfile(data.preferences.interest_profile);setCreators(toLines(data.preferences.creators));setDisabled(toLines(data.preferences.disabled_sources));setExcluded(toLines(data.preferences.excluded_topics));}).catch(e=>{if(active)setMessage(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
 async function save(event:React.FormEvent){event.preventDefault();setSaving(true);setMessage("");try{const response=await fetch("/api/preferences",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({preferences:{interest_profile:profile,creators:fromLines(creators),disabled_sources:fromLines(disabled),excluded_topics:fromLines(excluded)}})});if(!response.ok)throw new Error("As preferências não foram salvas.");const result=await response.json();setMessage("Preferências salvas, versão "+result.version+". Serão usadas na próxima edição.");}catch(e){setMessage(e instanceof Error?e.message:"Falha ao salvar.");}finally{setSaving(false);}}
 if(loading)return <p className="empty">Carregando preferências…</p>;
 return <form className="settings-form" onSubmit={save}>
  <label htmlFor="interest-profile">Mapa de interesses</label>
  <textarea id="interest-profile" value={profile} onChange={e=>setProfile(e.target.value)} rows={9} maxLength={12000}/>
  <p className="form-hint">Descreva assuntos, profundidade, autores e tipos de descoberta que merecem prioridade.</p>
  <label htmlFor="creators">Criadores e canais acompanhados, um por linha</label>
  <textarea id="creators" value={creators} onChange={e=>setCreators(e.target.value)} rows={7}/>
  <label htmlFor="disabled">Fontes que não deseja acompanhar, um nome por linha</label>
  <textarea id="disabled" value={disabled} onChange={e=>setDisabled(e.target.value)} rows={4}/>
  <label htmlFor="excluded">Assuntos que deseja evitar, um por linha</label>
  <textarea id="excluded" value={excluded} onChange={e=>setExcluded(e.target.value)} rows={4}/>
  <div className="settings-actions"><button className="primary" disabled={saving}>{saving?"Salvando…":"Salvar preferências"}</button><a href="/">Voltar à edição</a></div>
  {message?<p className="notice" role="status">{message}</p>:null}
 </form>;
}
