import { describe, expect, it } from "vitest";
import { analyze, evaluateCrawlers } from "../lib/analyze";
import { parseRobots } from "../lib/robots";
import { extractHtmlFacts } from "../lib/html";
import type { SiteSnapshot, SubResource } from "../lib/types";

function resource(text: string, url = "https://example.com/robots.txt"): SubResource {
  return { ok: true, status: 200, url, text };
}

function snapshot(overrides: Partial<SiteSnapshot> = {}): SiteSnapshot {
  return {
    requestedUrl: "https://example.com/",
    finalUrl: "https://example.com/",
    status: 200,
    headers: { "content-type": "text/html" },
    html: "<html><body><h1>Hoi</h1></body></html>",
    responseTimeMs: 200,
    redirects: [],
    truncated: false,
    robots: null,
    llms: null,
    llmsFull: null,
    sitemap: null,
    ...overrides,
  };
}

const richHtml = `<!doctype html>
<html lang="nl">
  <head>
    <title>Voorbeeldsite — alles op orde</title>
    <meta name="description" content="Een voorbeeldpagina die alle controles zou moeten halen, met een nette beschrijving.">
    <link rel="canonical" href="https://example.com/">
    <meta property="og:title" content="Voorbeeldsite">
    <meta property="og:description" content="Een voorbeeldpagina.">
    <script type="application/ld+json">
      {"@context":"https://schema.org","@type":"Organization","name":"Voorbeeld"}
    </script>
  </head>
  <body>
    <nav><a href="/docs">Docs</a></nav>
    <main>
      <h1>Hoofdonderwerp</h1>
      <h2>Een sectie</h2>
      <p>${"Dit is een zin met genoeg woorden om als echte inhoud te tellen. ".repeat(20)}</p>
      <img src="/a.png" alt="Beschrijving">
    </main>
  </body>
</html>`;

describe("evaluateCrawlers", () => {
  it("reports every crawler as allowed when there is no robots.txt", () => {
    const verdicts = evaluateCrawlers(null);
    expect(verdicts.every((v) => v.allowed)).toBe(true);
    expect(verdicts.every((v) => v.matchedAgent === null)).toBe(true);
  });

  it("separates blocked training crawlers from allowed search crawlers", () => {
    const robots = parseRobots(
      [
        "User-agent: *",
        "Allow: /",
        "User-agent: GPTBot",
        "User-agent: ClaudeBot",
        "Disallow: /",
      ].join("\n"),
    );
    const byToken = Object.fromEntries(
      evaluateCrawlers(robots).map((v) => [v.token, v]),
    );

    expect(byToken["GPTBot"].allowed).toBe(false);
    expect(byToken["ClaudeBot"].allowed).toBe(false);
    expect(byToken["OAI-SearchBot"].allowed).toBe(true);
    expect(byToken["Claude-User"].allowed).toBe(true);
    expect(byToken["GPTBot"].matchedRule).toBe("Disallow: /");
  });

  it("evaluates the path that was actually scanned", () => {
    const robots = parseRobots(["User-agent: *", "Disallow: /private"].join("\n"));
    expect(evaluateCrawlers(robots, "/private/page")[0].allowed).toBe(false);
    expect(evaluateCrawlers(robots, "/public")[0].allowed).toBe(true);
  });
});

describe("extractHtmlFacts", () => {
  it("pulls out the metadata a model relies on", () => {
    const facts = extractHtmlFacts(richHtml);

    expect(facts.title).toBe("Voorbeeldsite — alles op orde");
    expect(facts.lang).toBe("nl");
    expect(facts.canonical).toBe("https://example.com/");
    expect(facts.jsonLd).toHaveLength(1);
    expect(facts.jsonLd[0].types).toEqual(["Organization"]);
    expect(facts.hasMainLandmark).toBe(true);
    expect(facts.hasNavLandmark).toBe(true);
    expect(facts.imagesMissingAlt).toBe(0);
  });

  it("does not count script or style contents as readable text", () => {
    const facts = extractHtmlFacts(
      `<html><body><p>Zichtbaar</p><script>var geheim = "onzichtbaar onzichtbaar";</script><style>.a{color:red}</style></body></html>`,
    );

    expect(facts.text).toBe("Zichtbaar");
    expect(facts.wordCount).toBe(1);
    expect(facts.scriptCount).toBe(1);
  });

  it("flags an unhydrated single-page-app shell", () => {
    const facts = extractHtmlFacts(
      `<html><body><div id="root"></div><script src="/bundle.js"></script></body></html>`,
    );

    expect(facts.spaRootMarker).toBe('div id="root"');
    expect(facts.wordCount).toBe(0);
  });

  it("does not flag a server-rendered page that happens to use #root", () => {
    const facts = extractHtmlFacts(
      `<html><body><div id="root"><p>${"echte inhoud ".repeat(80)}</p></div></body></html>`,
    );

    expect(facts.spaRootMarker).toBeNull();
  });

  it("marks malformed JSON-LD as invalid rather than throwing", () => {
    const facts = extractHtmlFacts(
      `<html><head><script type="application/ld+json">{"@type": "Thing",}</script></head><body></body></html>`,
    );

    expect(facts.jsonLd).toHaveLength(1);
    expect(facts.jsonLd[0].valid).toBe(false);
  });

  it("collects types from an @graph wrapper", () => {
    const facts = extractHtmlFacts(
      `<html><head><script type="application/ld+json">{"@graph":[{"@type":"Article"},{"@type":"Person"}]}</script></head><body></body></html>`,
    );

    expect(facts.jsonLd[0].types.sort()).toEqual(["Article", "Person"]);
  });
});

describe("analyze", () => {
  it("scores a well-prepared site highly", () => {
    const report = analyze(
      snapshot({
        html: richHtml,
        robots: resource("User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml"),
        llms: resource("# Voorbeeld", "https://example.com/llms.txt"),
        sitemap: {
          ok: true,
          status: 200,
          url: "https://example.com/sitemap.xml",
          text: "<urlset><url><loc>https://example.com/</loc></url></urlset>",
        },
      }),
    );

    expect(report.score).toBeGreaterThan(85);
    expect(report.grade).toBe("A");
    expect(report.priorities.length).toBeLessThan(3);
  });

  it("scores a JavaScript-only page with no metadata poorly", () => {
    const report = analyze(
      snapshot({
        html: `<html><head></head><body><div id="root"></div><script src="/b.js"></script></body></html>`,
      }),
    );

    expect(report.score).toBeLessThan(50);
    const jsFinding = report.categories
      .flatMap((c) => c.findings)
      .find((f) => f.id === "content-without-js");

    expect(jsFinding?.verdict).toBe("fail");
    // The most consequential problem should lead the fix list.
    expect(report.priorities[0].id).toBe("content-without-js");
  });

  it("does not penalise a site for blocking training crawlers only", () => {
    const permissive = analyze(
      snapshot({ html: richHtml, robots: resource("User-agent: *\nAllow: /") }),
    );
    const noTraining = analyze(
      snapshot({
        html: richHtml,
        robots: resource(
          [
            "User-agent: *",
            "Allow: /",
            "User-agent: GPTBot",
            "User-agent: ClaudeBot",
            "User-agent: CCBot",
            "User-agent: Google-Extended",
            "Disallow: /",
          ].join("\n"),
        ),
      }),
    );

    expect(noTraining.score).toBe(permissive.score);
  });

  it("penalises blocking the crawlers that feed AI answers", () => {
    const report = analyze(
      snapshot({ html: richHtml, robots: resource("User-agent: *\nDisallow: /") }),
    );
    const policy = report.categories
      .flatMap((c) => c.findings)
      .find((f) => f.id === "ai-crawler-policy");

    expect(policy?.verdict).toBe("fail");
    expect(policy?.score).toBe(0);
  });

  it("judges the meta description at both ends of the range", () => {
    const describedAs = (content: string) =>
      analyze(
        snapshot({
          html: `<html lang="nl"><head><title>Een titel die lang genoeg is</title><meta name="description" content="${content}"></head><body><h1>Kop</h1></body></html>`,
        }),
      )
        .categories.flatMap((c) => c.findings)
        .find((f) => f.id === "meta-description")!;

    const good = describedAs(
      "Een beschrijving van precies de juiste lengte die de pagina in één volledige zin samenvat.",
    );
    expect(good.verdict).toBe("pass");

    expect(describedAs("Te kort.").verdict).toBe("warn");

    // A 341-character description, the length that prompted this check.
    const long = describedAs("Woord ".repeat(57));
    expect(long.detail).toMatch(/34\d tekens/);
    expect(long.verdict).toBe("warn");
    expect(long.advice).toBeDefined();
  });

  it("treats a noindex header as a blocking problem", () => {
    const report = analyze(
      snapshot({
        html: richHtml,
        headers: { "content-type": "text/html", "x-robots-tag": "noindex, nofollow" },
      }),
    );
    const noindex = report.categories
      .flatMap((c) => c.findings)
      .find((f) => f.id === "noindex");

    expect(noindex?.verdict).toBe("fail");
  });

  it("keeps every category weight-consistent and bounded", () => {
    const report = analyze(snapshot({ html: richHtml }));

    expect(report.score).toBeGreaterThanOrEqual(0);
    expect(report.score).toBeLessThanOrEqual(100);
    for (const category of report.categories) {
      expect(category.score).not.toBeNull();
      expect(category.score!).toBeGreaterThanOrEqual(0);
      expect(category.score!).toBeLessThanOrEqual(100);
      for (const f of category.findings) {
        expect(f.score).toBeGreaterThanOrEqual(0);
        expect(f.score).toBeLessThanOrEqual(1);
      }
    }
  });
});
