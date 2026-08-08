import { analyze } from "./analyze";
import { FetchRejected, normaliseUrl, safeFetch, tryFetch } from "./safe-fetch";
import { parseRobots } from "./robots";
import type { Report, SiteSnapshot, SubResource } from "./types";

/**
 * Plenty of sites answer 200 with an HTML error page — or a JSON error body —
 * for a missing text file. Treating that as "robots.txt exists" would be worse
 * than useless, so we insist the response actually looks like the file we
 * asked for rather than trusting the status code.
 */
export function looksLikeResource(
  status: number,
  contentType: string,
  body: string,
  expect: "text" | "xml",
): boolean {
  if (status !== 200) return false;

  const type = contentType.toLowerCase();
  const trimmed = body.trimStart();
  if (trimmed.length === 0) return false;

  const isHtml = type.includes("text/html") || /^<(!doctype html|html)\b/i.test(trimmed);
  if (isHtml) return false;

  if (expect === "xml") {
    return trimmed.startsWith("<");
  }

  // A plain-text file never opens with a JSON or XML document.
  if (type.includes("json") || /^[{[]/.test(trimmed)) return false;
  if (trimmed.startsWith("<")) return false;

  return true;
}

function asTextResource(
  response: Awaited<ReturnType<typeof tryFetch>>,
  expect: "text" | "xml",
): SubResource | null {
  if (!response) return null;

  return {
    ok: looksLikeResource(
      response.status,
      response.headers["content-type"] ?? "",
      response.body,
      expect,
    ),
    status: response.status,
    url: response.url,
    text: response.body,
  };
}

export async function scan(input: string): Promise<Report> {
  const url = normaliseUrl(input);
  const page = await safeFetch(url);

  const contentType = page.headers["content-type"]?.toLowerCase() ?? "";
  if (contentType && !/(text\/html|application\/xhtml)/.test(contentType)) {
    throw new FetchRejected(
      `Deze URL levert "${contentType.split(";")[0]}" op, geen HTML-pagina.`,
      "invalid_url",
    );
  }

  const origin = new URL(page.url).origin;

  const [robotsResponse, llmsResponse, llmsFullResponse] = await Promise.all([
    tryFetch(`${origin}/robots.txt`),
    tryFetch(`${origin}/llms.txt`),
    tryFetch(`${origin}/llms-full.txt`),
  ]);

  const robots = asTextResource(robotsResponse, "text");

  // Prefer the sitemap the site itself advertises over the conventional path.
  const declared = robots?.ok ? parseRobots(robots.text).sitemaps[0] : undefined;
  let sitemapUrl = `${origin}/sitemap.xml`;
  if (declared) {
    try {
      sitemapUrl = new URL(declared, origin).toString();
    } catch {
      // Malformed Sitemap: line — fall back to the conventional location.
    }
  }
  const sitemap = asTextResource(await tryFetch(sitemapUrl), "xml");

  const snapshot: SiteSnapshot = {
    requestedUrl: url.toString(),
    finalUrl: page.url,
    status: page.status,
    headers: page.headers,
    html: page.body,
    responseTimeMs: page.durationMs,
    redirects: page.redirects,
    truncated: page.truncated,
    robots,
    llms: asTextResource(llmsResponse, "text"),
    llmsFull: asTextResource(llmsFullResponse, "text"),
    sitemap,
  };

  return analyze(snapshot);
}
