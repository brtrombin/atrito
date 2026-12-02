import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function publicIpv4(value: string) {
  const parts = value.split(".").map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a,b,c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 0 || b === 168)) return false;
  if (a === 192 && b === 0 && c === 2) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function publicIpv6(value: string) {
  const address = value.toLowerCase().split("%")[0];
  if (address.startsWith("::ffff:")) return false;
  // Only global-unicast 2000::/3 is accepted. Documentation, transition,
  // unique-local, link-local, multicast and unspecified ranges are rejected.
  if (!/^2|^3/.test(address)) return false;
  if (address.startsWith("2001:db8:") || address.startsWith("2002:")) return false;
  return true;
}

export function isPublicAddress(value: string) {
  const version = isIP(value);
  if (version === 4) return publicIpv4(value);
  if (version === 6) return publicIpv6(value);
  return false;
}

async function validatePublicHttps(url: URL) {
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Only credential-free HTTPS URLs are allowed.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".test")) {
    throw new Error("Local and private hostnames are not allowed.");
  }
  if (isIP(host)) {
    if (!isPublicAddress(host)) throw new Error("Private IP address rejected.");
    return;
  }
  const records = await lookup(host, { all: true, verbatim: true });
  if (!records.length || records.some(record => !isPublicAddress(record.address))) {
    throw new Error("Hostname resolves to a private or non-public address.");
  }
}

export async function safeFetchText(
  input: string,
  options: { maxBytes?: number; timeoutMs?: number; maxRedirects?: number; accept?: string } = {}
) {
  const maxBytes = options.maxBytes ?? 2_000_000;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxRedirects = options.maxRedirects ?? 4;
  let current = new URL(input);

  for (let attempt = 0; attempt <= maxRedirects; attempt++) {
    await validatePublicHttps(current);
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        accept: options.accept ?? "text/html,application/xhtml+xml,application/xml,text/xml,*/*;q=0.8",
        "user-agent": "AtritoMagazine/2.0"
      }
    });

    if ([301,302,303,307,308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || attempt === maxRedirects) throw new Error("Redirect limit reached.");
      current = new URL(location, current);
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("Upstream returned HTTP " + response.status);
    }
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > maxBytes) {
      await response.body?.cancel();
      throw new Error("Upstream response is too large.");
    }
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) throw new Error("Upstream response is too large.");
    return { text, finalUrl: current.toString(), contentType: response.headers.get("content-type") ?? "" };
  }
  throw new Error("Could not fetch upstream resource.");
}

export function extractPublishedDate(html: string): string | null {
  const patterns = [
    /<meta[^>]+(?:property|name)=["'](?:article:published_time|datePublished|datepublished|og:published_time)["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:article:published_time|datePublished|datepublished|og:published_time)["']/i,
    /<time[^>]+datetime=["']([^"']+)["']/i,
    /"(?:datePublished|uploadDate)"\s*:\s*"([^"]+)"/i,
    /(?:uploadDate|publishDate|datePublished)["']?\s*[:=]\s*["']([^"']+)["']/i
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (!match?.[1]) continue;
    const timestamp = Date.parse(match[1]);
    if (Number.isFinite(timestamp)) return new Date(timestamp).toISOString();
  }
  return null;
}

export function isDirectYouTubeVideo(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtu.be") return url.pathname.length > 1 && !url.searchParams.has("list");
    if (host !== "youtube.com" && host !== "m.youtube.com") return false;
    if (url.pathname !== "/watch") return false;
    if (!url.searchParams.get("v") || url.searchParams.has("list")) return false;
    return true;
  } catch {
    return false;
  }
}
