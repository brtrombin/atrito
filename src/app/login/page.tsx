import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { LoginForm } from "@/components/login-form";
export const dynamic = "force-dynamic";
export default async function LoginPage() {
  let authenticated = false;
  try {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase.auth.getUser();
    authenticated = Boolean(data.user);
  } catch { /* Mostra formulário para tratar a configuração no envio. */ }
  if (authenticated) redirect("/");
  return <main className="login"><section className="login-card">
    <a className="brand" href="/"><span className="mark">a</span><span className="brand-name">Atrito</span></a>
    <h1>Entre na sua leitura.</h1><p>Uma revista pessoal, todos os dias. Acesse com sua senha privada.</p>
    <LoginForm />
  </section></main>;
}
