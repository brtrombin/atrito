import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { EditionReader } from "@/components/edition-reader";
import { getDashboardSnapshot } from "@/lib/dashboard";

export const dynamic = "force-dynamic";
export default async function HomePage() {
  const supabase = await createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const dashboard = await getDashboardSnapshot();
  const { data: edition, error } = await supabase.from("atrito_v2_editions")
    .select("id,issue_date,intro,section_editorials,status,edition_articles(section_key,position,article:atrito_v2_articles(id,title,canonical_url,source_name,published_at,region,kind,summary,why_relevant))")
    .eq("user_id", auth.user.id).eq("status", "published")
    .order("issue_date", { ascending: false }).limit(1).maybeSingle();

  const links = (edition as any)?.edition_articles ?? [];
  const articles = links.filter((link: any) => link.article)
    .sort((a: any, b: any) => a.position - b.position)
    .map((link: any) => ({ ...link.article, section_key: link.section_key }));

  const { data: events } = (edition as any)?.id
    ? await supabase.from("atrito_v2_cultural_events")
      .select("id,title,starts_on,starts_at,venue,category,price_text,url,source_name")
      .eq("edition_id", (edition as any).id).order("starts_on")
    : { data: [] };

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const after = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const { data: personalEvents } = await supabase.from("atrito_v2_personal_events")
    .select("id,title,event_date,starts_at,location").eq("user_id", auth.user.id)
    .gte("event_date", today).lte("event_date", after).order("event_date").limit(30);
  const { data: saved } = await supabase.from("atrito_v2_saved_articles")
    .select("article_id").eq("user_id", auth.user.id);
  const { data: reads } = await supabase.from("atrito_v2_article_reads")
    .select("article_id").eq("user_id", auth.user.id);
  const { data: ratings } = await supabase.from("atrito_v2_article_feedback")
    .select("article_id,rating").eq("user_id", auth.user.id);

  return <EditionReader
    email={auth.user.email ?? ""}
    edition={edition ? { ...edition, articles } as any : null}
    events={(events ?? []) as any}
    personalEvents={(personalEvents ?? []) as any}
    savedIds={(saved ?? []).map((row: any) => row.article_id)}
    readIds={(reads ?? []).map((row: any) => row.article_id)}
    dashboard={dashboard}
    initialRatings={Object.fromEntries((ratings??[]).map((row:any)=>[row.article_id,row.rating]))}
    databaseError={error?.message ?? ""}
  />;
}
