import {redirect} from "next/navigation";
import {createServerSupabaseClient} from "@/lib/supabase/server";
import {SettingsForm} from "@/components/settings-form";
export const dynamic="force-dynamic";
export default async function SettingsPage(){
 const db=await createServerSupabaseClient();const {data}=await db.auth.getUser();if(!data.user)redirect("/login");
 return <main className="shell"><header className="mast"><a className="brand" href="/"><span className="mark">a</span><span className="brand-name">Atrito</span></a><nav className="mast-actions"><a href="/">Edição</a><a href="/archive">Arquivo</a><a href="/saved">Salvos</a></nav></header><section className="hero"><div><div className="date">Configuração editorial</div><h1>Preferências<em>.</em></h1></div></section><section className="settings-intro"><p>O mapa abaixo orienta a curadoria, sem criar cotas rígidas. As alterações valem para as próximas edições e não reescrevem o histórico.</p></section><SettingsForm/></main>;
}
