export function canonicalUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "::1") return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_cid|mc_eid)/i.test(key)) url.searchParams.delete(key);
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/$/, "");
    return url.toString();
  } catch { return null; }
}
export function wordCount(value: string) { return value.trim().split(/\s+/).filter(Boolean).length; }
export function inWindow(value: string, kind: "news" | "essay" | "article" | "video", now = Date.now()) {
  const time = Date.parse(value);
  if (!Number.isFinite(time) || time > now + 3600000) return false;
  const hours = kind === "news" ? 48 : kind === "essay" ? 72 : 168;
  return now - time <= hours * 3600000;
}
export function issueDateSaoPaulo(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const v = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return v.year + "-" + v.month + "-" + v.day;
}

export function isValidIsoDate(value:string) {
 if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(value))return false;
 const date=new Date(value+"T12:00:00Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
